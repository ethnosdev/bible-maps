import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';

import 'models.dart';
import 'svg_path_parser.dart';

const List<BibleMapLegendItem> _defaultLegendItems = [
  BibleMapLegendItem(key: 'legend_city', symbol: 'city'),
  BibleMapLegendItem(key: 'legend_town', symbol: 'town'),
  BibleMapLegendItem(key: 'legend_site', symbol: 'site'),
  BibleMapLegendItem(key: 'legend_mountain', symbol: 'mountain'),
  BibleMapLegendItem(key: 'legend_uncertain', symbol: 'uncertain'),
  BibleMapLegendItem(key: 'legend_river', symbol: 'river'),
  BibleMapLegendItem(key: 'legend_road', symbol: 'road'),
  BibleMapLegendItem(key: 'legend_road_uncertain', symbol: 'road_uncertain'),
];

List<BibleMapLegendItem> _effectiveLegendItems(
  BibleMapBundle bundle,
  BibleMapTheme theme,
) {
  final hasInnerBorders = bundle.layers.any(
    (l) => l.kind == BibleMapLayerKind.polygon && l.innerBorders != null,
  );
  final showRegionBorders = theme.regionStroke != null && hasInnerBorders;
  final raw = bundle.legendItems.isNotEmpty
      ? bundle.legendItems
      : _defaultLegendItems;
  final items = raw
      .where((i) => i.symbol != 'region_border' || showRegionBorders)
      .toList();
  if (showRegionBorders && !items.any((i) => i.symbol == 'region_border')) {
    items.add(const BibleMapLegendItem(
      key: 'legend_region_border',
      symbol: 'region_border',
    ));
  }
  return items;
}

/// Pre-parsed paths and polyline subpaths for a [BibleMapBundle] so repaints skip SVG parsing.
class CompiledBibleMap {
  CompiledBibleMap(this.bundle)
      : polygonPaths = {
          for (final layer in bundle.layers)
            if (layer.kind == BibleMapLayerKind.polygon)
              for (final f in layer.polygons) '${layer.id}:${f.id}': parseSvgPath(f.d),
        },
        innerBordersPaths = {
          for (final layer in bundle.layers)
            if (layer.kind == BibleMapLayerKind.polygon && layer.innerBorders != null)
              layer.id: parseSvgPath(layer.innerBorders!),
        },
        linePaths = {
          for (final layer in bundle.layers)
            if (layer.kind == BibleMapLayerKind.line)
              for (final f in layer.lines) '${layer.id}:${f.id}': parseSvgPath(f.d),
        };

  final BibleMapBundle bundle;
  final Map<String, Path> polygonPaths;
  final Map<String, Path> innerBordersPaths;
  final Map<String, Path> linePaths;
}

class _CachedTextLine {
  const _CachedTextLine({
    required this.fill,
    required this.halo,
    required this.baselineOffset,
  });

  final TextPainter fill;
  final TextPainter? halo;
  final double baselineOffset;
}

class _CachedLabel {
  const _CachedLabel({
    required this.lines,
    required this.fontSize,
  });

  final List<_CachedTextLine> lines;
  final double fontSize;
}

/// Pre-laid-out [TextPainter] cache keyed by label identity, rebuilt only when
/// data, language, theme, certainty flags, or variant selection change.
class BibleMapTextCache {
  BibleMapTextCache._(this._entries);

  final Map<String, _CachedLabel> _entries;

  factory BibleMapTextCache.build({
    required BibleMapBundle bundle,
    required BibleMapTranslations translations,
    BibleMapTranslations? fallbackTranslations,
    required BibleMapTheme theme,
    String? fontFamily,
    required bool showUncertain,
    required bool strictCertainty,
    required Map<String, String> variants,
  }) {
    final entries = <String, _CachedLabel>{};
    final ty = bundle.typography;
    final rtl = translations.isRtl;
    final textDir = translations.textDirection;

    _CachedLabel layout(
      String text, {
      required double fontSize,
      required Color color,
      Color? haloColor,
      double haloWidth = 0,
      FontWeight fontWeight = FontWeight.w400,
      FontStyle fontStyle = FontStyle.normal,
      double letterSpacing = 0,
      bool twoLine = false,
    }) {
      final parts = twoLine ? splitTwoLines(text) : <String>[text];
      final lines = <_CachedTextLine>[];
      for (final part in parts) {
        TextPainter? halo;
        if (haloColor != null && haloWidth > 0) {
          halo = TextPainter(
            text: TextSpan(
              text: part,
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
        }
        final fill = TextPainter(
          text: TextSpan(
            text: part,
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
        lines.add(
          _CachedTextLine(
            fill: fill,
            halo: halo,
            baselineOffset:
                fill.computeDistanceToActualBaseline(TextBaseline.alphabetic),
          ),
        );
      }
      return _CachedLabel(lines: lines, fontSize: fontSize);
    }

    for (final layer in bundle.layers) {
      if (layer.kind == BibleMapLayerKind.label) {
        for (final f in layer.labels) {
          final isRegion = f.style == 'region';
          final rawName = f.ns == 'regions'
              ? translations.regionName(f.id, bundle.era, fallbackTranslations)
              : translations.placeName(
                  f.id,
                  bundle.era,
                  fallback: fallbackTranslations,
                );
          var text = (!isRegion && f.confidence.isUncertain)
              ? uncertainTag(rawName, translations.lang)
              : rawName;
          if (isRegion && theme.regionLabelUppercase && !rtl) {
            text = text.toUpperCase();
          }
          final isArabic = translations.lang == 'ar';
          entries['label:${layer.id}:${f.id}'] = isRegion
              ? layout(
                  text,
                  fontSize: isArabic ? ty.regionSize + 2 : ty.regionSize,
                  color: _withAlpha(
                    theme.regionLabelFill,
                    isArabic ? theme.regionLabelOpacity * 0.85 : theme.regionLabelOpacity,
                  ),
                  fontWeight: isArabic ? FontWeight.w700 : FontWeight.w600,
                  letterSpacing: isArabic ? 0.0 : theme.regionLabelLetterSpacing,
                  twoLine: f.label.twoLine,
                )
              : layout(
                  text,
                  fontSize: f.importance == 3
                      ? double.parse((ty.waterSize * 0.8).toStringAsFixed(1))
                      : ty.waterSize,
                  color: theme.waterLabelFill,
                  haloColor: theme.waterLabelHalo ?? theme.labelHalo,
                  haloWidth: theme.labelHaloWidth,
                  fontStyle: rtl ? FontStyle.normal : FontStyle.italic,
                  twoLine: f.label.twoLine,
                );
        }
      } else if (layer.kind == BibleMapLayerKind.point) {
        for (final f in layer.points) {
          final hollow = f.confidence.isUncertain;
          if (!showUncertain && hollow) continue;
          String? sel;
          if (f.group != null) {
            sel = variants[f.group] ??
                bundle.variants[f.group]?.defaultOption ??
                'all';
            if (sel != 'all' && sel != f.variant) continue;
          }
          final useShort = f.group != null && sel != 'all';
          var text = translations.placeName(
            f.id,
            bundle.era,
            fallback: fallbackTranslations,
            useShort: useShort,
          );
          if (hollow) {
            text = uncertainTag(text, translations.lang);
          } else if (strictCertainty &&
              f.confidence == BibleMapConfidence.moderate) {
            text = '$text ${uncertainQuestionMark(translations.lang)}';
          }
          final isCapital = layer.role == 'capital';
          entries['point:${layer.id}:${f.id}'] = layout(
            text,
            fontSize: isCapital ? ty.placeSize(1) : ty.placeSize(f.importance),
            color: theme.labelFill,
            haloColor: theme.labelHalo,
            haloWidth: theme.labelHaloWidth,
            fontWeight:
                (isCapital || f.importance == 1) ? FontWeight.w700 : FontWeight.w400,
            fontStyle: (hollow && !rtl) ? FontStyle.italic : FontStyle.normal,
            twoLine: f.label.twoLine,
          );
        }
      }
    }

    // Furniture entries.
    entries['ui:title'] = theme.uiTitlePanel
        ? layout(
            translations.mapTitle(bundle.id),
            fontSize: 21,
            color: theme.uiText,
            fontWeight: FontWeight.w700,
          )
        : layout(
            translations.mapTitle(bundle.id),
            fontSize: 24,
            color: theme.uiText,
            haloColor: theme.labelHalo,
            haloWidth: 4,
            fontWeight: FontWeight.w700,
          );
    entries['ui:north'] = layout(
      translations.uiLabel('north_letter', fallbackTranslations),
      fontSize: 14,
      color: theme.uiText,
      haloColor: theme.labelHalo,
      haloWidth: theme.labelHaloWidth,
      fontWeight: FontWeight.w700,
    );
    entries['ui:scale_0'] = layout(
      '0',
      fontSize: 11,
      color: theme.uiText,
      haloColor: theme.labelHalo,
      haloWidth: theme.labelHaloWidth,
    );
    entries['ui:scale_km'] = layout(
      '${bundle.furniture.scaleKm.formattedValue} ${translations.uiLabel('scale_km', fallbackTranslations)}',
      fontSize: 11,
      color: theme.uiText,
      haloColor: theme.labelHalo,
      haloWidth: theme.labelHaloWidth,
    );
    if (bundle.furniture.scaleKm.value % 2 == 0) {
      final mid = (bundle.furniture.scaleKm.value / 2).round().toString();
      entries['ui:scale_km_mid'] = layout(
        mid,
        fontSize: 11,
        color: theme.uiText,
        haloColor: theme.labelHalo,
        haloWidth: theme.labelHaloWidth,
      );
    }
    entries['ui:scale_mi'] = layout(
      '${bundle.furniture.scaleMi.formattedValue} ${translations.uiLabel('scale_mi', fallbackTranslations)}',
      fontSize: 11,
      color: theme.uiText,
      haloColor: theme.labelHalo,
      haloWidth: theme.labelHaloWidth,
    );
    if (bundle.furniture.scaleMi.value % 2 == 0) {
      final mid = (bundle.furniture.scaleMi.value / 2).round().toString();
      entries['ui:scale_mi_mid'] = layout(
        mid,
        fontSize: 11,
        color: theme.uiText,
        haloColor: theme.labelHalo,
        haloWidth: theme.labelHaloWidth,
      );
    }
    entries['ui:legend_title'] = layout(
      translations.uiLabel('legend_title', fallbackTranslations),
      fontSize: 14,
      color: theme.uiText,
      fontWeight: FontWeight.w700,
    );
    for (final item in _effectiveLegendItems(bundle, theme)) {
      entries['ui:${item.key}'] = layout(
        translations.uiLabel(item.key, fallbackTranslations),
        fontSize: 12,
        color: theme.uiText,
      );
    }

    return BibleMapTextCache._(entries);
  }

  _CachedLabel? _get(String key) => _entries[key];
}

Color _withAlpha(Color color, double opacity) =>
    color.withAlpha((opacity.clamp(0.0, 1.0) * 255).round());

Path _starPath(double cx, double cy, double outerR, double innerR) {
  final path = Path();
  for (var i = 0; i < 10; i++) {
    final angle = (-90 + i * 36) * math.pi / 180.0;
    final r = i.isEven ? outerR : innerR;
    final px = cx + math.cos(angle) * r;
    final py = cy + math.sin(angle) * r;
    if (i == 0) {
      path.moveTo(px, py);
    } else {
      path.lineTo(px, py);
    }
  }
  path.close();
  return path;
}

/// Renders a [CompiledBibleMap] onto a Flutter [Canvas] in its native viewport
/// coordinates (e.g. `1000 x 1250`).
class BibleMapPainter extends CustomPainter {
  const BibleMapPainter({
    required this.compiled,
    required this.textCache,
    required this.translations,
    required this.theme,
    required this.visibleLayers,
    this.fallbackTranslations,
    this.showUncertain = true,
    this.strictCertainty = false,
    this.variants = const {},
    this.showFurniture = true,
    this.labelScale = 1.0,
    this.fontFamily,
  });

  final CompiledBibleMap compiled;
  final BibleMapTextCache textCache;
  final BibleMapTranslations translations;
  final BibleMapTranslations? fallbackTranslations;
  final BibleMapTheme theme;
  final Set<String> visibleLayers;
  final bool showUncertain;
  final bool strictCertainty;
  final Map<String, String> variants;
  final bool showFurniture;
  final double labelScale;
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

    final inset = theme.frameOuterBg != null ? theme.frameInset : 0.0;
    canvas.save();
    canvas.scale(scaleX, scaleY);

    if (theme.frameOuterBg != null) {
      canvas.drawRect(
        Offset.zero & vp,
        Paint()..color = theme.frameOuterBg!,
      );
    }

    canvas.save();
    canvas.clipRect(Rect.fromLTWH(inset, inset, vp.width - inset * 2, vp.height - inset * 2));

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

    if (showFurniture) {
      _paintFrame(canvas);
    }

    canvas.restore();
  }

  void _paintPolygons(Canvas canvas, BibleMapLayer layer) {
    if (layer.id == 'land' && theme.waterlineStroke != null) {
      final steps = <(double, double)>[
        (theme.waterlineWidth * 2.8, theme.waterlineOpacity * 0.28),
        (theme.waterlineWidth * 1.8, theme.waterlineOpacity * 0.55),
        (theme.waterlineWidth * 0.9, theme.waterlineOpacity),
      ];
      for (final (sw, op) in steps) {
        final wlPaint = Paint()
          ..color = _withAlpha(theme.waterlineStroke!, op)
          ..strokeWidth = sw
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        for (final f in layer.polygons) {
          final path = compiled.polygonPaths['${layer.id}:${f.id}'];
          if (path != null) canvas.drawPath(path, wlPaint);
        }
      }
    }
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
      } else if (layer.id == 'regions' || layer.role == 'regions') {
        final idx = (f.fillIndex ?? 0) % theme.regionFills.length;
        canvas.drawPath(
          path,
          Paint()
            ..color = _withAlpha(theme.regionFills[idx], theme.regionOpacity)
            ..style = PaintingStyle.fill,
        );
      } else if (layer.role == 'empire') {
        final emp = theme.empireColors[layer.id];
        final fill = emp?.fill ??
            theme.regionFills[(f.fillIndex ?? 0) % theme.regionFills.length];
        final opacity = emp?.opacity ?? theme.regionOpacity;
        final stroke = emp?.stroke ?? theme.regionStroke ?? const Color(0xFF555555);
        canvas.drawPath(
          path,
          Paint()
            ..color = _withAlpha(fill, opacity)
            ..style = PaintingStyle.fill,
        );
        final strokePaint = Paint()
          ..color = stroke
          ..strokeWidth = emp?.strokeWidth ?? 1.5
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        _drawDashedPath(canvas, path, strokePaint, emp?.dash ?? const []);
      }
    }
    if ((layer.id == 'regions' || layer.role == 'regions') &&
        theme.regionStroke != null) {
      final innerPath = compiled.innerBordersPaths[layer.id];
      if (innerPath != null) {
        final strokePaint = Paint()
          ..color = theme.regionStroke!
          ..strokeWidth = theme.regionStrokeWidth
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        _drawDashedPath(canvas, innerPath, strokePaint, theme.regionStrokeDash);
      }
    }
  }

  void _paintLines(Canvas canvas, BibleMapLayer layer) {
    if (layer.id == 'roads' && theme.roadCasing != null && theme.roadCasingWidth > 0) {
      final solid = <BibleMapLineFeature>[];
      final uncertain = <BibleMapLineFeature>[];
      for (final f in layer.lines) {
        if (!_variantOk(f.group, f.variant)) continue;
        if (!showUncertain && f.confidence.isUncertain) continue;
        if (f.confidence.isUncertain) {
          uncertain.add(f);
        } else {
          solid.add(f);
        }
      }
      final casingPaint = Paint()
        ..color = theme.roadCasing!
        ..strokeWidth = theme.roadCasingWidth
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke;
      for (final f in solid) {
        final path = compiled.linePaths['${layer.id}:${f.id}'];
        if (path != null) canvas.drawPath(path, casingPaint);
      }
      final corePaint = Paint()
        ..color = theme.roadStroke
        ..strokeWidth = theme.roadStrokeWidth
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke;
      for (final f in solid) {
        final path = compiled.linePaths['${layer.id}:${f.id}'];
        if (path != null) {
          canvas.drawPath(path, corePaint);
          if (f.direction != null) {
            _paintRouteArrows(canvas, path, f.direction!, theme.roadCasing!, theme.roadStrokeWidth);
          }
        }
      }
      final uw = math.max(1.1, theme.roadStrokeWidth + 0.3);
      final uncPaint = Paint()
        ..color = theme.roadCasing!
        ..strokeWidth = uw
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke;
      for (final f in uncertain) {
        final path = compiled.linePaths['${layer.id}:${f.id}'];
        if (path != null) {
          _drawDashedPath(canvas, path, uncPaint, theme.roadUncertainDash);
          if (f.direction != null) {
            _paintRouteArrows(canvas, path, f.direction!, theme.roadCasing!, uw);
          }
        }
      }
      return;
    }

    for (final f in layer.lines) {
      if (!_variantOk(f.group, f.variant)) continue;
      if (!showUncertain && f.confidence.isUncertain) continue;
      final path = compiled.linePaths['${layer.id}:${f.id}'];
      if (path == null) continue;

      if (layer.id == 'rivers') {
        final rw = f.riverClass == 'tributary'
            ? (theme.riverTributaryWidth ?? theme.riverStrokeWidth * 0.65)
            : theme.riverStrokeWidth;
        canvas.drawPath(
          path,
          Paint()
            ..color = theme.riverStroke
            ..strokeWidth = rw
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
      } else if (layer.id == 'roads' ||
          layer.id == 'routes' ||
          layer.role == 'route' ||
          (f.variant != null && theme.routeColors.containsKey(f.variant)) ||
          (f.group != null && theme.routeColors.containsKey(f.group))) {
        final hasVariantStyle = f.variant != null &&
            (theme.routeColors.containsKey(f.variant) ||
                theme.routeDashes.containsKey(f.variant));
        final isRoute = layer.id == 'routes' ||
            layer.role == 'route' ||
            hasVariantStyle ||
            (f.group != null && theme.routeColors.containsKey(f.group));
        final routeKey = hasVariantStyle ? f.variant! : (f.group ?? layer.id);
        final strokeColor = isRoute
            ? (theme.routeColors[routeKey] ?? theme.roadStroke)
            : theme.roadStroke;
        final sw = isRoute
            ? math.max(theme.roadStrokeWidth, 2.0)
            : theme.roadStrokeWidth;
        final paint = Paint()
          ..color = strokeColor
          ..strokeWidth = sw
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        final List<double> dash;
        if (isRoute && theme.routeDashes.containsKey(routeKey)) {
          final customDash = theme.routeDashes[routeKey]!;
          dash = customDash.isNotEmpty
              ? customDash
              : (f.confidence.isUncertain ? theme.roadUncertainDash : const []);
        } else if (f.confidence.isUncertain) {
          dash = theme.roadUncertainDash;
        } else {
          dash = theme.roadDash;
        }
        _drawDashedPath(canvas, path, paint, dash);

        if (f.direction != null) {
          _paintRouteArrows(canvas, path, f.direction!, strokeColor, sw);
        }
      }
    }
  }

  void _paintRouteArrows(
    Canvas canvas,
    Path path,
    String direction,
    Color color,
    double strokeWidth,
  ) {
    final arrowPaint = Paint()
      ..color = color
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke;

    for (final metric in path.computeMetrics()) {
      final total = metric.length;
      if (total < 16) continue;
      final count = total < 90
          ? 1
          : total < 240
              ? 2
              : 3;
      final fracs = direction == 'both' && count == 1
          ? const [0.35, 0.65]
          : List.generate(count, (i) => (i + 1) / (count + 1));

      for (var i = 0; i < fracs.length; i++) {
        final tangent = metric.getTangentForOffset(total * fracs[i]);
        if (tangent == null) continue;
        var angle = math.atan2(tangent.vector.dy, tangent.vector.dx);
        if (direction == 'backward' || (direction == 'both' && i.isOdd)) {
          angle += math.pi;
        }
        canvas.save();
        canvas.translate(tangent.position.dx, tangent.position.dy);
        canvas.rotate(angle);
        final chevron = Path()
          ..moveTo(-5, -3.5)
          ..lineTo(1, 0)
          ..lineTo(-5, 3.5);
        canvas.drawPath(chevron, arrowPaint);
        canvas.restore();
      }
    }
  }

  void _paintLabels(Canvas canvas, BibleMapLayer layer) {
    for (final f in layer.labels) {
      final cached = textCache._get('label:${layer.id}:${f.id}');
      if (cached == null) continue;
      _paintCachedLabel(canvas, cached, f.label, applyZoomScale: true);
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
      final center = Offset(f.x, f.y);

      if (layer.role == 'capital') {
        final star = _starPath(
          f.x,
          f.y,
          ty.markerRadius(1) * 1.6,
          ty.markerRadius(1) * 0.69,
        );
        canvas.drawPath(
          star,
          Paint()
            ..color = hollow ? theme.markerHollowFill : theme.markerFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawPath(
          star,
          Paint()
            ..color = hollow ? theme.markerHollowStroke : theme.markerStroke
            ..strokeWidth = hollow ? 1.6 : 1.1
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke,
        );
      } else if (layer.role == 'refuge') {
        final outerR = r + 2.6;
        final innerR = math.max(1.8, r * 0.65);
        final ringColor = hollow ? theme.markerHollowStroke : theme.markerFill;
        canvas.drawCircle(
          center,
          outerR,
          Paint()
            ..color = theme.markerHollowFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawCircle(
          center,
          outerR,
          Paint()
            ..color = ringColor
            ..strokeWidth = 1.4
            ..style = PaintingStyle.stroke,
        );
        if (hollow) {
          canvas.drawCircle(
            center,
            innerR,
            Paint()
              ..color = theme.markerHollowFill
              ..style = PaintingStyle.fill,
          );
          canvas.drawCircle(
            center,
            innerR,
            Paint()
              ..color = theme.markerHollowStroke
              ..strokeWidth = 1.2
              ..style = PaintingStyle.stroke,
          );
        } else {
          canvas.drawCircle(
            center,
            innerR,
            Paint()
              ..color = theme.markerFill
              ..style = PaintingStyle.fill,
          );
        }
      } else if (f.category == 'mountain') {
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
      final cached = textCache._get('point:${layer.id}:${f.id}');
      if (cached == null) continue;
      final hollow = f.confidence.isUncertain;
      final labelPos = (translations.isRtl && hollow && f.label.anchor == BibleMapAnchor.left)
          ? BibleMapLabelPos(
              x: f.label.x + 5.0,
              y: f.label.y,
              anchor: f.label.anchor,
              rotation: f.label.rotation,
              twoLine: f.label.twoLine,
            )
          : f.label;
      _paintCachedLabel(canvas, cached, labelPos, applyZoomScale: true);
    }
  }

  void _paintFurniture(Canvas canvas) {
    final f = bundle.furniture;
    final ty = bundle.typography;
    final rtl = translations.isRtl;

    // Title
    final title = textCache._get('ui:title');
    if (title != null) {
      if (theme.uiTitlePanel && title.lines.isNotEmpty) {
        final inset = theme.frameOuterBg != null ? theme.frameInset : 0.0;
        const padX = 18.0;
        final boxX = inset + 12.0;
        final boxY = inset + 12.0;
        const boxH = 44.0;
        final boxW = math.max(220.0, title.lines.first.fill.width + padX * 2);
        final rect = RRect.fromRectAndRadius(
          Rect.fromLTWH(boxX, boxY, boxW, boxH),
          const Radius.circular(4),
        );
        canvas.drawRRect(
          rect,
          Paint()
            ..color = _withAlpha(theme.uiPanel, theme.uiPanelOpacity)
            ..style = PaintingStyle.fill,
        );
        canvas.drawRRect(
          rect,
          Paint()
            ..color = theme.uiPanelStroke
            ..strokeWidth = 1
            ..style = PaintingStyle.stroke,
        );
        final tx = rtl ? boxX + boxW - padX : boxX + padX;
        final tAnchor = rtl ? BibleMapAnchor.right : BibleMapAnchor.left;
        _paintCachedLabel(
          canvas,
          title,
          BibleMapLabelPos(x: tx, y: boxY + 29, anchor: tAnchor),
        );
      } else {
        _paintCachedLabel(
          canvas,
          title,
          BibleMapLabelPos(
            x: f.titleOffset.dx,
            y: f.titleOffset.dy,
            anchor: BibleMapAnchor.left,
          ),
        );
      }
    }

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
        ..strokeWidth = 1.5
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke,
    );
    canvas.drawPath(
      arrow,
      Paint()
        ..color = theme.uiText
        ..style = PaintingStyle.fill,
    );
    final north = textCache._get('ui:north');
    if (north != null) {
      _paintCachedLabel(
        canvas,
        north,
        BibleMapLabelPos(x: n.dx, y: n.dy - 34, anchor: BibleMapAnchor.center),
      );
    }

    // Scale bar
    void drawScale(
      double y,
      BibleMapScaleUnit unit,
      String labelKey,
      String midKey,
    ) {
      final x = f.scaleBarOffset.dx;
      final len = unit.length;
      final bar = Path()
        ..moveTo(x, y - 5)
        ..lineTo(x, y)
        ..lineTo(x + len, y)
        ..lineTo(x + len, y - 5)
        ..moveTo(x + len / 2, y - 4)
        ..lineTo(x + len / 2, y);
      canvas.drawPath(
        bar,
        Paint()
          ..color = theme.uiText
          ..strokeWidth = 1.6
          ..style = PaintingStyle.stroke,
      );
      final zero = textCache._get('ui:scale_0');
      if (zero != null) {
        _paintCachedLabel(
          canvas,
          zero,
          BibleMapLabelPos(x: x, y: y + 14, anchor: BibleMapAnchor.center),
        );
      }
      final mid = textCache._get(midKey);
      if (mid != null) {
        _paintCachedLabel(
          canvas,
          mid,
          BibleMapLabelPos(x: x + len / 2, y: y + 14, anchor: BibleMapAnchor.center),
        );
      }
      final val = textCache._get(labelKey);
      if (val != null) {
        _paintCachedLabel(
          canvas,
          val,
          BibleMapLabelPos(x: x + len, y: y + 14, anchor: BibleMapAnchor.center),
        );
      }
    }

    drawScale(f.scaleBarOffset.dy, f.scaleKm, 'ui:scale_km', 'ui:scale_km_mid');
    drawScale(f.scaleBarOffset.dy + 30, f.scaleMi, 'ui:scale_mi', 'ui:scale_mi_mid');

    // Legend
    final lg = f.legendRect;
    void Function(double, double) symbolDrawer(BibleMapLegendItem item) {
      switch (item.symbol) {
        case 'capital':
          return (cx, cy) {
            final star = _starPath(
              cx,
              cy,
              ty.markerRadius(1) * 1.45,
              ty.markerRadius(1) * 0.62,
            );
            canvas.drawPath(star, Paint()..color = theme.markerFill);
            canvas.drawPath(
              star,
              Paint()
                ..color = theme.markerStroke
                ..strokeWidth = 1.0
                ..strokeJoin = StrokeJoin.round
                ..style = PaintingStyle.stroke,
            );
          };
        case 'city':
          return (cx, cy) {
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
          };
        case 'town':
          return (cx, cy) {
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
          };
        case 'site':
          return (cx, cy) {
            final h = ty.markerRadius(3) * 1.15;
            final diamond = Path()
              ..moveTo(cx, cy - h)
              ..lineTo(cx + h, cy)
              ..lineTo(cx, cy + h)
              ..lineTo(cx - h, cy)
              ..close();
            canvas.drawPath(diamond, Paint()..color = theme.markerFill);
            canvas.drawPath(
              diamond,
              Paint()
                ..color = theme.markerStroke
                ..strokeWidth = theme.markerStrokeWidth
                ..style = PaintingStyle.stroke,
            );
          };
        case 'refuge':
          return (cx, cy) {
            final c = Offset(cx, cy);
            final outerR = ty.markerRadius(2) + 2.6;
            final innerR = math.max(1.8, ty.markerRadius(2) * 0.65);
            canvas.drawCircle(c, outerR, Paint()..color = theme.markerHollowFill);
            canvas.drawCircle(
              c,
              outerR,
              Paint()
                ..color = theme.markerFill
                ..strokeWidth = 1.4
                ..style = PaintingStyle.stroke,
            );
            canvas.drawCircle(c, innerR, Paint()..color = theme.markerFill);
          };
        case 'mountain':
          return (cx, cy) {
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
          };
        case 'uncertain':
          return (cx, cy) {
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
          };
        case 'river':
          return (cx, cy) {
            final wave = Path()
              ..moveTo(cx - 14, cy)
              ..quadraticBezierTo(cx - 5, cy - 3, cx, cy)
              ..quadraticBezierTo(cx + 5, cy + 3, cx + 14, cy);
            canvas.drawPath(
              wave,
              Paint()
                ..color = theme.riverStroke
                ..strokeWidth = theme.riverStrokeWidth
                ..strokeCap = StrokeCap.round
                ..style = PaintingStyle.stroke,
            );
          };
        case 'road':
          return (cx, cy) {
            final line = Path()
              ..moveTo(cx - 14, cy)
              ..lineTo(cx + 14, cy);
            if (theme.roadCasing != null && theme.roadCasingWidth > 0) {
              canvas.drawPath(
                line,
                Paint()
                  ..color = theme.roadCasing!
                  ..strokeWidth = theme.roadCasingWidth
                  ..strokeCap = StrokeCap.round
                  ..style = PaintingStyle.stroke,
              );
            }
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
          };
        case 'road_uncertain':
          return (cx, cy) {
            final line = Path()
              ..moveTo(cx - 14, cy)
              ..lineTo(cx + 14, cy);
            final color = theme.roadCasing ?? theme.roadStroke;
            final sw = theme.roadCasing != null
                ? math.max(1.1, theme.roadStrokeWidth + 0.3)
                : theme.roadStrokeWidth;
            _drawDashedPath(
              canvas,
              line,
              Paint()
                ..color = color
                ..strokeWidth = sw
                ..strokeCap = StrokeCap.round
                ..style = PaintingStyle.stroke,
              theme.roadUncertainDash,
            );
          };
        case 'region_border':
          return (cx, cy) {
            final line = Path()
              ..moveTo(cx - 14, cy)
              ..lineTo(cx + 14, cy);
            _drawDashedPath(
              canvas,
              line,
              Paint()
                ..color = theme.regionStroke ?? const Color(0xFF7A7A7A)
                ..strokeWidth = theme.regionStrokeWidth > 0 ? theme.regionStrokeWidth : 0.7
                ..strokeCap = StrokeCap.round
                ..style = PaintingStyle.stroke,
              theme.regionStrokeDash,
            );
          };
        case 'route':
          return (cx, cy) {
            final key = item.group ?? '';
            final strokeColor = theme.routeColors[key] ?? theme.roadStroke;
            final sw = math.max(theme.roadStrokeWidth, 2.0);
            final dash = theme.routeDashes[key] ?? const [];
            final line = Path()
              ..moveTo(cx - 14, cy)
              ..lineTo(cx + 14, cy);
            final paint = Paint()
              ..color = strokeColor
              ..strokeWidth = sw
              ..strokeCap = StrokeCap.round
              ..strokeJoin = StrokeJoin.round
              ..style = PaintingStyle.stroke;
            _drawDashedPath(canvas, line, paint, dash);
            if (item.direction != null) {
              final arrow = item.direction == 'backward'
                  ? (Path()
                    ..moveTo(cx + 2, cy - 3)
                    ..lineTo(cx - 3, cy)
                    ..lineTo(cx + 2, cy + 3))
                  : (Path()
                    ..moveTo(cx - 2, cy - 3)
                    ..lineTo(cx + 3, cy)
                    ..lineTo(cx - 2, cy + 3));
              canvas.drawPath(arrow, paint);
            }
          };
        case 'empire':
          return (cx, cy) {
            final emp = theme.empireColors[item.group ?? ''];
            final fill = emp?.fill ?? theme.regionFills.first;
            final opacity = emp?.opacity ?? theme.regionOpacity;
            final stroke = emp?.stroke ?? theme.regionStroke ?? const Color(0xFF555555);
            final rr = RRect.fromRectAndRadius(
              Rect.fromLTWH(cx - 12, cy - 5, 24, 10),
              const Radius.circular(1.5),
            );
            canvas.drawRRect(
              rr,
              Paint()
                ..color = _withAlpha(fill, opacity)
                ..style = PaintingStyle.fill,
            );
            final strokePaint = Paint()
              ..color = stroke
              ..strokeWidth = 1.3
              ..style = PaintingStyle.stroke;
            _drawDashedPath(
              canvas,
              Path()..addRRect(rr),
              strokePaint,
              emp?.dash ?? const [],
            );
          };
        default:
          return (cx, cy) {
            canvas.drawCircle(Offset(cx, cy), 3, Paint()..color = theme.markerFill);
          };
      }
    }

    final entries = _effectiveLegendItems(bundle, theme)
        .map((item) => (item.key, symbolDrawer(item)))
        .toList(growable: false);

    const lgRowPitch = 18.0;
    final lgHeight = 52.0 + entries.length * lgRowPitch;
    final lgY = lg.bottom - lgHeight;
    final rrect = RRect.fromRectAndRadius(
      Rect.fromLTWH(lg.left, lgY, lg.width, lgHeight),
      const Radius.circular(6),
    );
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
    final anchor = rtl ? BibleMapAnchor.right : BibleMapAnchor.left;

    final lgTitle = textCache._get('ui:legend_title');
    if (lgTitle != null) {
      _paintCachedLabel(
        canvas,
        lgTitle,
        BibleMapLabelPos(x: titleX, y: lgY + 23, anchor: anchor),
      );
    }

    for (var i = 0; i < entries.length; i++) {
      final (key, drawSymbol) = entries[i];
      final cy = lgY + 42 + i * lgRowPitch;
      drawSymbol(symX, cy);
      final lbl = textCache._get('ui:$key');
      if (lbl != null) {
        _paintCachedLabel(
          canvas,
          lbl,
          BibleMapLabelPos(x: txtX, y: cy + 4, anchor: anchor),
        );
      }
    }
  }

  void _paintFrame(Canvas canvas) {
    final f = bundle.furniture;
    final frameStroke = theme.frameStroke;
    if (frameStroke == null) return;
    final vp = bundle.viewport;
    final inset = theme.frameInset;
    canvas.drawRect(
      Rect.fromLTWH(inset, inset, vp.width - inset * 2, vp.height - inset * 2),
      Paint()
        ..color = frameStroke
        ..strokeWidth = theme.frameStrokeWidth
        ..style = PaintingStyle.stroke,
    );
    if (theme.frameDouble && inset >= 6) {
      final o = inset - 3.5;
      canvas.drawRect(
        Rect.fromLTWH(o, o, vp.width - o * 2, vp.height - o * 2),
        Paint()
          ..color = frameStroke
          ..strokeWidth = 0.7
          ..style = PaintingStyle.stroke,
      );
    }
    if (theme.isPrint && f.graticuleTicks.isNotEmpty) {
      final outerEdge = theme.frameDouble && inset >= 6 ? inset - 3.5 : inset;
      final tickPaint = Paint()
        ..color = frameStroke
        ..strokeWidth = 0.8
        ..style = PaintingStyle.stroke;

      void paintOuterLabel(String text, Offset pos, {double angleRad = 0}) {
        final tp = TextPainter(
          text: TextSpan(
            text: text,
            style: TextStyle(
              fontFamily: fontFamily,
              fontSize: 8.0,
              color: _withAlpha(frameStroke, 0.85),
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
        final baseline = tp.computeDistanceToActualBaseline(TextBaseline.alphabetic);
        if (angleRad != 0) {
          canvas.save();
          canvas.translate(pos.dx, pos.dy);
          canvas.rotate(angleRad);
          tp.paint(canvas, Offset(-tp.width / 2, -baseline));
          canvas.restore();
        } else {
          tp.paint(canvas, Offset(pos.dx - tp.width / 2, pos.dy - baseline));
        }
      }

      if (theme.frameOuterBg != null && inset >= 18) {
        for (final t in f.graticuleTicks) {
          if (t.edge == 'left') {
            canvas.drawLine(Offset(outerEdge, t.pos), Offset(outerEdge - 3.5, t.pos), tickPaint);
            paintOuterLabel(t.label, Offset(outerEdge / 2 - 1, t.pos), angleRad: -math.pi / 2);
          } else if (t.edge == 'right') {
            final rx = vp.width - outerEdge;
            final lx = vp.width - outerEdge / 2 + 1;
            canvas.drawLine(Offset(rx, t.pos), Offset(rx + 3.5, t.pos), tickPaint);
            paintOuterLabel(t.label, Offset(lx, t.pos), angleRad: math.pi / 2);
          } else if (t.edge == 'top') {
            canvas.drawLine(Offset(t.pos, outerEdge), Offset(t.pos, outerEdge - 3.5), tickPaint);
            paintOuterLabel(t.label, Offset(t.pos, outerEdge - 6));
          } else if (t.edge == 'bottom') {
            final by = vp.height - outerEdge;
            canvas.drawLine(Offset(t.pos, by), Offset(t.pos, by + 3.5), tickPaint);
            paintOuterLabel(t.label, Offset(t.pos, by + 11.5));
          }
        }
      }
    }
  }

  void _paintCachedLabel(
    Canvas canvas,
    _CachedLabel label,
    BibleMapLabelPos pos, {
    bool applyZoomScale = false,
  }) {
    final rot = pos.rotation ?? 0.0;
    final scale = applyZoomScale ? labelScale : 1.0;
    final needsTransform = rot != 0.0 || scale != 1.0;

    if (needsTransform) {
      canvas.save();
      canvas.translate(pos.x, pos.y);
      if (rot != 0.0) canvas.rotate(rot * math.pi / 180.0);
      if (scale != 1.0) canvas.scale(scale, scale);
    }

    final originX = needsTransform ? 0.0 : pos.x;
    final originY = needsTransform ? 0.0 : pos.y;

    if (label.lines.length == 2) {
      final lh = label.fontSize * 1.15;
      _paintLine(canvas, label.lines[0], Offset(originX, originY - lh * 0.45), pos.anchor);
      _paintLine(canvas, label.lines[1], Offset(originX, originY + lh * 0.55), pos.anchor);
    } else if (label.lines.isNotEmpty) {
      _paintLine(canvas, label.lines[0], Offset(originX, originY), pos.anchor);
    }

    if (needsTransform) {
      canvas.restore();
    }
  }

  void _paintLine(
    Canvas canvas,
    _CachedTextLine line,
    Offset baselinePos,
    BibleMapAnchor anchor,
  ) {
    final dx = switch (anchor) {
      BibleMapAnchor.left => baselinePos.dx,
      BibleMapAnchor.center => baselinePos.dx - line.fill.width / 2,
      BibleMapAnchor.right => baselinePos.dx - line.fill.width,
    };
    final topLeft = Offset(dx, baselinePos.dy - line.baselineOffset);
    line.halo?.paint(canvas, topLeft);
    line.fill.paint(canvas, topLeft);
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
        oldDelegate.textCache != textCache ||
        oldDelegate.translations != translations ||
        oldDelegate.fallbackTranslations != fallbackTranslations ||
        oldDelegate.theme != theme ||
        oldDelegate.showUncertain != showUncertain ||
        oldDelegate.strictCertainty != strictCertainty ||
        oldDelegate.showFurniture != showFurniture ||
        oldDelegate.labelScale != labelScale ||
        oldDelegate.fontFamily != fontFamily ||
        !setEquals(oldDelegate.visibleLayers, visibleLayers) ||
        !mapEquals(oldDelegate.variants, variants);
  }
}
