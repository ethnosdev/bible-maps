import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';

import 'models.dart';
import 'svg_path_parser.dart';

/// Pre-parsed paths for a [BibleMapBundle] so repaints skip SVG parsing.
class CompiledBibleMap {
  CompiledBibleMap(this.bundle)
      : polygonPaths = {
          for (final layer in bundle.layers)
            if (layer.kind == BibleMapLayerKind.polygon)
              for (final f in layer.polygons) '${layer.id}:${f.id}': parseSvgPath(f.d),
        },
        linePaths = {
          for (final layer in bundle.layers)
            if (layer.kind == BibleMapLayerKind.line)
              for (final f in layer.lines) '${layer.id}:${f.id}': parseSvgPath(f.d),
        };

  final BibleMapBundle bundle;
  final Map<String, Path> polygonPaths;
  final Map<String, Path> linePaths;
}

Color _withAlpha(Color color, double opacity) =>
    color.withAlpha((opacity.clamp(0.0, 1.0) * 255).round());

/// Renders a [CompiledBibleMap] onto a Flutter [Canvas] in its native viewport
/// coordinates (e.g. `1000 x 1250`).
class BibleMapPainter extends CustomPainter {
  const BibleMapPainter({
    required this.compiled,
    required this.translations,
    required this.theme,
    required this.visibleLayers,
    this.fallbackTranslations,
    this.showUncertain = true,
    this.strictCertainty = false,
    this.variants = const {},
    this.showFurniture = true,
    this.selectedPlaceId,
    this.fontFamily,
  });

  final CompiledBibleMap compiled;
  final BibleMapTranslations translations;
  final BibleMapTranslations? fallbackTranslations;
  final BibleMapTheme theme;
  final Set<String> visibleLayers;
  final bool showUncertain;
  final bool strictCertainty;
  final Map<String, String> variants;
  final bool showFurniture;
  final String? selectedPlaceId;
  final String? fontFamily;

  BibleMapBundle get bundle => compiled.bundle;

  bool _variantOk(String? group, String? variant) {
    if (group == null) return true;
    final selected =
        variants[group] ?? bundle.variants[group]?.defaultOption ?? 'all';
    return selected == 'all' || selected == variant;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final vp = bundle.viewport;
    final scaleX = size.width / vp.width;
    final scaleY = size.height / vp.height;

    canvas.save();
    canvas.scale(scaleX, scaleY);

    for (final layer in bundle.layers) {
      if (!visibleLayers.contains(layer.id)) continue;
      switch (layer.kind) {
        case BibleMapLayerKind.background:
          canvas.drawRect(
            Offset.zero & vp,
            Paint()..color = theme.background,
          );
        case BibleMapLayerKind.polygon:
          _paintPolygons(canvas, layer);
        case BibleMapLayerKind.line:
          _paintLines(canvas, layer);
        case BibleMapLayerKind.label:
          _paintLabels(canvas, layer);
        case BibleMapLayerKind.point:
          _paintPoints(canvas, layer);
      }
    }

    if (showFurniture) {
      _paintFurniture(canvas);
    }

    canvas.restore();
  }

  void _paintPolygons(Canvas canvas, BibleMapLayer layer) {
    for (final f in layer.polygons) {
      final path = compiled.polygonPaths['${layer.id}:${f.id}'];
      if (path == null) continue;

      if (layer.id == 'land') {
        canvas.drawPath(
          path,
          Paint()
            ..color = theme.landFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawPath(
          path,
          Paint()
            ..color = theme.landStroke
            ..strokeWidth = theme.landStrokeWidth
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke,
        );
      } else if (layer.id == 'water') {
        canvas.drawPath(
          path,
          Paint()
            ..color = theme.lakeFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawPath(
          path,
          Paint()
            ..color = theme.lakeStroke
            ..strokeWidth = theme.lakeStrokeWidth
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke,
        );
      } else if (layer.id == 'regions') {
        final idx = (f.fillIndex ?? 0) % theme.regionFills.length;
        canvas.drawPath(
          path,
          Paint()
            ..color = _withAlpha(theme.regionFills[idx], theme.regionOpacity)
            ..style = PaintingStyle.fill,
        );

        if (idx < theme.regionPatterns.length) {
          final pattern = theme.regionPatterns[idx];
          if (pattern != 'none') {
            _paintRegionPattern(canvas, path, pattern);
          }
        }

        if (f.confidence != BibleMapConfidence.disputed) {
          final strokePaint = Paint()
            ..color = theme.regionStroke
            ..strokeWidth = theme.regionStrokeWidth
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke;
          _drawDashedPath(canvas, path, strokePaint, theme.regionStrokeDash);
        }
      }
    }
  }

  void _paintRegionPattern(Canvas canvas, Path clipPath, String pattern) {
    final bounds = clipPath.getBounds();
    canvas.save();
    canvas.clipPath(clipPath);
    final paint = Paint()
      ..color = _withAlpha(const Color(0xFF000000), 0.35)
      ..strokeWidth = 0.7
      ..style = PaintingStyle.stroke;

    switch (pattern) {
      case 'dots':
        paint.style = PaintingStyle.fill;
        for (var x = (bounds.left / 6).floor() * 6.0; x <= bounds.right; x += 6) {
          for (var y = (bounds.top / 6).floor() * 6.0; y <= bounds.bottom; y += 6) {
            canvas.drawCircle(Offset(x + 3, y + 3), 0.9, paint);
          }
        }
      case 'hatch45':
        final span = bounds.width + bounds.height;
        for (var offset = -bounds.height; offset <= span; offset += 7) {
          canvas.drawLine(
            Offset(bounds.left + offset, bounds.bottom),
            Offset(bounds.left + offset + bounds.height, bounds.top),
            paint,
          );
        }
      case 'hatch135':
        final span = bounds.width + bounds.height;
        for (var offset = -bounds.height; offset <= span; offset += 7) {
          canvas.drawLine(
            Offset(bounds.left + offset, bounds.top),
            Offset(bounds.left + offset + bounds.height, bounds.bottom),
            paint,
          );
        }
      case 'cross':
        for (var x = (bounds.left / 7).floor() * 7.0; x <= bounds.right; x += 7) {
          canvas.drawLine(Offset(x, bounds.top), Offset(x, bounds.bottom), paint);
        }
        for (var y = (bounds.top / 7).floor() * 7.0; y <= bounds.bottom; y += 7) {
          canvas.drawLine(Offset(bounds.left, y), Offset(bounds.right, y), paint);
        }
    }
    canvas.restore();
  }

  void _paintLines(Canvas canvas, BibleMapLayer layer) {
    for (final f in layer.lines) {
      if (!showUncertain && f.confidence.isUncertain) continue;
      final path = compiled.linePaths['${layer.id}:${f.id}'];
      if (path == null) continue;

      if (layer.id == 'rivers') {
        canvas.drawPath(
          path,
          Paint()
            ..color = theme.riverStroke
            ..strokeWidth = theme.riverStrokeWidth
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke,
        );
      } else if (layer.id == 'modern_borders') {
        final paint = Paint()
          ..color = theme.modernBorderStroke
          ..strokeWidth = theme.modernBorderStrokeWidth
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        _drawDashedPath(canvas, path, paint, theme.modernBorderDash);
      } else if (layer.id == 'roads') {
        final paint = Paint()
          ..color = theme.roadStroke
          ..strokeWidth = theme.roadStrokeWidth
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        final dash = f.confidence.isUncertain
            ? theme.roadUncertainDash
            : theme.roadDash;
        _drawDashedPath(canvas, path, paint, dash);
      }
    }
  }

  void _paintLabels(Canvas canvas, BibleMapLayer layer) {
    final ty = bundle.typography;
    final rtl = translations.isRtl;

    for (final f in layer.labels) {
      final isRegion = f.style == 'region';
      final rawName = f.ns == 'regions'
          ? translations.regionName(f.id, bundle.era, fallbackTranslations)
          : translations.placeName(f.id, bundle.era, fallbackTranslations);
      final text = (!isRegion && f.confidence.isUncertain) ? '$rawName (?)' : rawName;

      if (isRegion) {
        _drawText(
          canvas,
          text,
          Offset(f.label.x, f.label.y),
          f.label.anchor,
          fontSize: ty.regionSize,
          color: _withAlpha(theme.regionLabelFill, theme.regionLabelOpacity),
          fontWeight: FontWeight.w600,
          letterSpacing: rtl ? 0.0 : theme.regionLabelLetterSpacing,
        );
      } else {
        _drawText(
          canvas,
          text,
          Offset(f.label.x, f.label.y),
          f.label.anchor,
          fontSize: ty.waterSize,
          color: theme.waterLabelFill,
          haloColor: theme.labelHalo,
          haloWidth: theme.labelHaloWidth,
          fontStyle: FontStyle.italic,
        );
      }
    }
  }

  void _paintPoints(Canvas canvas, BibleMapLayer layer) {
    final ty = bundle.typography;
    final visiblePoints = layer.points.where((f) {
      if (!_variantOk(f.group, f.variant)) return false;
      if (!showUncertain && f.confidence.isUncertain) return false;
      return true;
    }).toList(growable: false);

    // Draw markers first so labels sit cleanly above them.
    for (final f in visiblePoints) {
      final r = ty.markerRadius(f.importance);
      final hollow = f.confidence.isUncertain;
      final isSelected = f.id == selectedPlaceId;
      final center = Offset(f.x, f.y);

      if (isSelected) {
        canvas.drawCircle(
          center,
          r + 5,
          Paint()
            ..color = _withAlpha(theme.roadStroke, 0.35)
            ..style = PaintingStyle.fill,
        );
      }

      if (f.category == 'mountain') {
        final h = r * 1.5;
        final tri = Path()
          ..moveTo(f.x, f.y - h)
          ..lineTo(f.x + h, f.y + r * 0.8)
          ..lineTo(f.x - h, f.y + r * 0.8)
          ..close();
        canvas.drawPath(
          tri,
          Paint()
            ..color = hollow ? theme.markerHollowFill : theme.mountainFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawPath(
          tri,
          Paint()
            ..color = hollow ? theme.markerHollowStroke : theme.mountainStroke
            ..strokeWidth = hollow ? 1.8 : 1.2
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke,
        );
      } else if (f.category == 'site') {
        final h = r * 1.15;
        final diamond = Path()
          ..moveTo(f.x, f.y - h)
          ..lineTo(f.x + h, f.y)
          ..lineTo(f.x, f.y + h)
          ..lineTo(f.x - h, f.y)
          ..close();
        canvas.drawPath(
          diamond,
          Paint()
            ..color = hollow ? theme.markerHollowFill : theme.markerFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawPath(
          diamond,
          Paint()
            ..color = hollow ? theme.markerHollowStroke : theme.markerStroke
            ..strokeWidth = hollow ? 1.8 : theme.markerStrokeWidth
            ..style = PaintingStyle.stroke,
        );
      } else {
        canvas.drawCircle(
          center,
          r,
          Paint()
            ..color = hollow ? theme.markerHollowFill : theme.markerFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawCircle(
          center,
          r,
          Paint()
            ..color = hollow ? theme.markerHollowStroke : theme.markerStroke
            ..strokeWidth = hollow ? 1.8 : theme.markerStrokeWidth
            ..style = PaintingStyle.stroke,
        );
      }
    }

    for (final f in visiblePoints) {
      final size = ty.placeSize(f.importance);
      final hollow = f.confidence.isUncertain;
      var text = translations.placeName(f.id, bundle.era, fallbackTranslations);
      if (hollow) {
        text = '$text (?)';
      } else if (strictCertainty && f.confidence == BibleMapConfidence.moderate) {
        text = '$text ?';
      }
      _drawText(
        canvas,
        text,
        Offset(f.label.x, f.label.y),
        f.label.anchor,
        fontSize: size,
        color: theme.labelFill,
        haloColor: theme.labelHalo,
        haloWidth: theme.labelHaloWidth,
        fontWeight: f.importance == 1 ? FontWeight.w700 : FontWeight.w400,
        fontStyle: hollow ? FontStyle.italic : FontStyle.normal,
      );
    }
  }

  void _paintFurniture(Canvas canvas) {
    final f = bundle.furniture;
    final ty = bundle.typography;
    final rtl = translations.isRtl;

    // Title
    _drawText(
      canvas,
      translations.mapTitle(bundle.id),
      f.titleOffset,
      BibleMapAnchor.start,
      fontSize: 24,
      color: theme.uiText,
      haloColor: theme.labelHalo,
      haloWidth: 4,
      fontWeight: FontWeight.w700,
    );

    // North arrow
    final n = f.northArrowOffset;
    final arrow = Path()
      ..moveTo(n.dx, n.dy - 28)
      ..lineTo(n.dx + 10, n.dy + 14)
      ..lineTo(n.dx, n.dy + 6)
      ..lineTo(n.dx - 10, n.dy + 14)
      ..close();
    canvas.drawPath(
      arrow,
      Paint()
        ..color = theme.labelHalo
        ..strokeWidth = 3
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke,
    );
    canvas.drawPath(
      arrow,
      Paint()
        ..color = theme.uiText
        ..style = PaintingStyle.fill,
    );
    _drawText(
      canvas,
      translations.uiLabel('north_letter', fallbackTranslations),
      Offset(n.dx, n.dy - 34),
      BibleMapAnchor.middle,
      fontSize: 14,
      color: theme.uiText,
      haloColor: theme.labelHalo,
      haloWidth: theme.labelHaloWidth,
      fontWeight: FontWeight.w700,
    );

    // Scale bar
    void drawScale(double y, BibleMapScaleUnit unit, String unitKey) {
      final x = f.scaleBarOffset.dx;
      final len = unit.length;
      final bar = Path()
        ..moveTo(x, y - 5)
        ..lineTo(x, y)
        ..lineTo(x + len, y)
        ..lineTo(x + len, y - 5)
        ..moveTo(x + len / 2, y - 3)
        ..lineTo(x + len / 2, y);
      canvas.drawPath(
        bar,
        Paint()
          ..color = theme.uiText
          ..strokeWidth = 1.6
          ..style = PaintingStyle.stroke,
      );
      _drawText(
        canvas,
        '0',
        Offset(x, y + 14),
        BibleMapAnchor.middle,
        fontSize: 11,
        color: theme.uiText,
        haloColor: theme.labelHalo,
        haloWidth: theme.labelHaloWidth,
      );
      _drawText(
        canvas,
        '${unit.formattedValue} ${translations.uiLabel(unitKey, fallbackTranslations)}',
        Offset(x + len, y + 14),
        BibleMapAnchor.middle,
        fontSize: 11,
        color: theme.uiText,
        haloColor: theme.labelHalo,
        haloWidth: theme.labelHaloWidth,
      );
    }

    drawScale(f.scaleBarOffset.dy, f.scaleKm, 'scale_km');
    drawScale(f.scaleBarOffset.dy + 30, f.scaleMi, 'scale_mi');

    // Legend
    final lg = f.legendRect;
    final rrect = RRect.fromRectAndRadius(lg, const Radius.circular(6));
    canvas.drawRRect(
      rrect,
      Paint()
        ..color = _withAlpha(theme.uiPanel, theme.uiPanelOpacity)
        ..style = PaintingStyle.fill,
    );
    canvas.drawRRect(
      rrect,
      Paint()
        ..color = theme.uiPanelStroke
        ..strokeWidth = 1
        ..style = PaintingStyle.stroke,
    );

    final symX = rtl ? lg.right - 26 : lg.left + 26;
    final txtX = rtl ? lg.right - 52 : lg.left + 52;
    final titleX = rtl ? lg.right - 14 : lg.left + 14;
    final anchor = rtl ? BibleMapAnchor.end : BibleMapAnchor.start;

    _drawText(
      canvas,
      translations.uiLabel('legend_title', fallbackTranslations),
      Offset(titleX, lg.top + 24),
      anchor,
      fontSize: 14,
      color: theme.uiText,
      fontWeight: FontWeight.w700,
    );

    final entries = <(String, void Function(double, double))>[
      (
        'legend_city',
        (cx, cy) {
          final c = Offset(cx, cy);
          canvas.drawCircle(c, ty.markerRadius(1), Paint()..color = theme.markerFill);
          canvas.drawCircle(
            c,
            ty.markerRadius(1),
            Paint()
              ..color = theme.markerStroke
              ..strokeWidth = theme.markerStrokeWidth
              ..style = PaintingStyle.stroke,
          );
        },
      ),
      (
        'legend_town',
        (cx, cy) {
          final c = Offset(cx, cy);
          canvas.drawCircle(c, ty.markerRadius(3), Paint()..color = theme.markerFill);
          canvas.drawCircle(
            c,
            ty.markerRadius(3),
            Paint()
              ..color = theme.markerStroke
              ..strokeWidth = theme.markerStrokeWidth
              ..style = PaintingStyle.stroke,
          );
        },
      ),
      (
        'legend_mountain',
        (cx, cy) {
          final tri = Path()
            ..moveTo(cx, cy - 7)
            ..lineTo(cx + 7, cy + 4)
            ..lineTo(cx - 7, cy + 4)
            ..close();
          canvas.drawPath(tri, Paint()..color = theme.mountainFill);
          canvas.drawPath(
            tri,
            Paint()
              ..color = theme.mountainStroke
              ..strokeWidth = 1.2
              ..strokeJoin = StrokeJoin.round
              ..style = PaintingStyle.stroke,
          );
        },
      ),
      (
        'legend_uncertain',
        (cx, cy) {
          final c = Offset(cx, cy);
          canvas.drawCircle(c, ty.markerRadius(2), Paint()..color = theme.markerHollowFill);
          canvas.drawCircle(
            c,
            ty.markerRadius(2),
            Paint()
              ..color = theme.markerHollowStroke
              ..strokeWidth = 1.8
              ..style = PaintingStyle.stroke,
          );
        },
      ),
      (
        'legend_road',
        (cx, cy) {
          final line = Path()
            ..moveTo(cx - 14, cy)
            ..lineTo(cx + 14, cy);
          _drawDashedPath(
            canvas,
            line,
            Paint()
              ..color = theme.roadStroke
              ..strokeWidth = theme.roadStrokeWidth
              ..strokeCap = StrokeCap.round
              ..style = PaintingStyle.stroke,
            theme.roadDash,
          );
        },
      ),
      (
        'legend_road_uncertain',
        (cx, cy) {
          final line = Path()
            ..moveTo(cx - 14, cy)
            ..lineTo(cx + 14, cy);
          _drawDashedPath(
            canvas,
            line,
            Paint()
              ..color = theme.roadStroke
              ..strokeWidth = theme.roadStrokeWidth
              ..strokeCap = StrokeCap.round
              ..style = PaintingStyle.stroke,
            theme.roadUncertainDash,
          );
        },
      ),
    ];

    for (var i = 0; i < entries.length; i++) {
      final (key, drawSymbol) = entries[i];
      final cy = lg.top + 50 + i * 21;
      drawSymbol(symX, cy);
      _drawText(
        canvas,
        translations.uiLabel(key, fallbackTranslations),
        Offset(txtX, cy + 4),
        anchor,
        fontSize: 12,
        color: theme.uiText,
      );
    }
  }

  /// Draws [text] whose baseline sits at `baselinePos.dy` and whose physical edge
  /// matches [anchor], mirroring the SVG renderer.
  void _drawText(
    Canvas canvas,
    String text,
    Offset baselinePos,
    BibleMapAnchor anchor, {
    required double fontSize,
    required Color color,
    Color? haloColor,
    double haloWidth = 0,
    FontWeight fontWeight = FontWeight.w400,
    FontStyle fontStyle = FontStyle.normal,
    double letterSpacing = 0,
  }) {
    final textDir = translations.textDirection;

    if (haloColor != null && haloWidth > 0) {
      final haloPainter = TextPainter(
        text: TextSpan(
          text: text,
          style: TextStyle(
            fontFamily: fontFamily,
            fontSize: fontSize,
            fontWeight: fontWeight,
            fontStyle: fontStyle,
            letterSpacing: letterSpacing,
            foreground: Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = haloWidth
              ..strokeJoin = StrokeJoin.round
              ..color = haloColor,
          ),
        ),
        textDirection: textDir,
      )..layout();
      haloPainter.paint(canvas, _textTopLeft(haloPainter, baselinePos, anchor));
    }

    final painter = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(
          fontFamily: fontFamily,
          fontSize: fontSize,
          fontWeight: fontWeight,
          fontStyle: fontStyle,
          letterSpacing: letterSpacing,
          color: color,
        ),
      ),
      textDirection: textDir,
    )..layout();
    painter.paint(canvas, _textTopLeft(painter, baselinePos, anchor));
  }

  Offset _textTopLeft(
    TextPainter painter,
    Offset baselinePos,
    BibleMapAnchor anchor,
  ) {
    final baseline = painter.computeDistanceToActualBaseline(TextBaseline.alphabetic);
    final dx = switch (anchor) {
      BibleMapAnchor.start => baselinePos.dx,
      BibleMapAnchor.middle => baselinePos.dx - painter.width / 2,
      BibleMapAnchor.end => baselinePos.dx - painter.width,
    };
    return Offset(dx, baselinePos.dy - baseline);
  }

  void _drawDashedPath(
    Canvas canvas,
    Path path,
    Paint paint,
    List<double> pattern,
  ) {
    if (pattern.isEmpty) {
      canvas.drawPath(path, paint);
      return;
    }
    for (final metric in path.computeMetrics()) {
      var distance = 0.0;
      var index = 0;
      var draw = true;
      while (distance < metric.length) {
        final len = pattern[index % pattern.length];
        final next = math.min(distance + len, metric.length);
        if (draw && next > distance) {
          canvas.drawPath(metric.extractPath(distance, next), paint);
        }
        distance = next;
        index++;
        draw = !draw;
      }
    }
  }

  @override
  bool shouldRepaint(covariant BibleMapPainter oldDelegate) {
    return oldDelegate.compiled != compiled ||
        oldDelegate.translations != translations ||
        oldDelegate.fallbackTranslations != fallbackTranslations ||
        oldDelegate.theme != theme ||
        oldDelegate.showUncertain != showUncertain ||
        oldDelegate.strictCertainty != strictCertainty ||
        oldDelegate.showFurniture != showFurniture ||
        oldDelegate.selectedPlaceId != selectedPlaceId ||
        oldDelegate.fontFamily != fontFamily ||
        !setEquals(oldDelegate.visibleLayers, visibleLayers) ||
        !mapEquals(oldDelegate.variants, variants);
  }
}
