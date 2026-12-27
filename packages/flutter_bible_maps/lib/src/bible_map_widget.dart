import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import 'bible_map_painter.dart';
import 'models.dart';

/// Interactive vector Bible map widget backed by [InteractiveViewer] and [CustomPainter].
///
/// Consumes the exact same pre-projected `.bundle.json`, `i18n/<lang>.json` and
/// `themes/<theme>.json` files used by the web demo and print exporters.
class BibleMapWidget extends StatefulWidget {
  const BibleMapWidget({
    super.key,
    required this.bundle,
    required this.translations,
    required this.theme,
    this.fallbackTranslations,
    this.visibleLayers,
    this.showUncertain = true,
    this.strictCertainty = false,
    this.variants,
    this.showFurniture = true,
    this.selectedPlaceId,
    this.onPlaceTap,
    this.minScale = 1.0,
    this.maxScale = 8.0,
    this.tapHitRadius = 22.0,
    this.fontFamily,
  });

  final BibleMapBundle bundle;
  final BibleMapTranslations translations;
  final BibleMapTranslations? fallbackTranslations;
  final BibleMapTheme theme;

  /// Layer IDs to display. Defaults to each layer's `defaultVisible`.
  final Set<String>? visibleLayers;

  /// Whether to show disputed and traditional sites/routes.
  final bool showUncertain;

  /// Whether to append `?` to moderate-confidence sites.
  final bool strictCertainty;

  /// Selected hypothesis per `alternate_group` (use `'all'` to show every candidate).
  final Map<String, String>? variants;

  /// Whether to render title, north arrow, scale bar and legend.
  final bool showFurniture;

  /// Highlights the place with this ID when non-null.
  final String? selectedPlaceId;

  /// Invoked when the user taps near a visible place marker.
  final ValueChanged<String>? onPlaceTap;

  final double minScale;
  final double maxScale;

  /// Hit radius in map viewport units for [onPlaceTap].
  final double tapHitRadius;

  final String? fontFamily;

  @override
  State<BibleMapWidget> createState() => _BibleMapWidgetState();
}

class _BibleMapWidgetState extends State<BibleMapWidget> {
  late CompiledBibleMap _compiled;
  late BibleMapTextCache _textCache;
  final TransformationController _transform = TransformationController();
  double _lastScale = 1.0;
  double _labelScale = 1.0;

  @override
  void initState() {
    super.initState();
    _compiled = CompiledBibleMap(widget.bundle);
    _rebuildTextCache();
    _transform.addListener(_onTransformChanged);
  }

  void _rebuildTextCache() {
    _textCache = BibleMapTextCache.build(
      bundle: widget.bundle,
      translations: widget.translations,
      fallbackTranslations: widget.fallbackTranslations,
      theme: widget.theme,
      fontFamily: widget.fontFamily,
      showUncertain: widget.showUncertain,
      strictCertainty: widget.strictCertainty,
      variants: _effectiveVariants,
    );
  }

  void _onTransformChanged() {
    final currentScale = _transform.value.getMaxScaleOnAxis();
    if ((currentScale - _lastScale).abs() >= 0.15) {
      final invScale = 1.0 / math.pow(currentScale.clamp(1.0, 8.0), 0.35);
      setState(() {
        _lastScale = currentScale;
        _labelScale = invScale.toDouble();
      });
    }
  }

  @override
  void didUpdateWidget(covariant BibleMapWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    final bundleChanged = !identical(oldWidget.bundle, widget.bundle);
    if (bundleChanged) {
      _compiled = CompiledBibleMap(widget.bundle);
      _transform.value = Matrix4.identity();
      _lastScale = 1.0;
      _labelScale = 1.0;
    }
    final oldVariants = oldWidget.variants ?? oldWidget.bundle.defaultVariants;
    if (bundleChanged ||
        oldWidget.translations != widget.translations ||
        oldWidget.fallbackTranslations != widget.fallbackTranslations ||
        oldWidget.theme != widget.theme ||
        oldWidget.fontFamily != widget.fontFamily ||
        oldWidget.showUncertain != widget.showUncertain ||
        oldWidget.strictCertainty != widget.strictCertainty ||
        !mapEquals(oldVariants, _effectiveVariants)) {
      _rebuildTextCache();
    }
  }

  @override
  void dispose() {
    _transform.removeListener(_onTransformChanged);
    _transform.dispose();
    super.dispose();
  }

  Set<String> get _effectiveLayers =>
      widget.visibleLayers ?? widget.bundle.defaultVisibleLayers;

  Map<String, String> get _effectiveVariants =>
      widget.variants ?? widget.bundle.defaultVariants;

  void _handleTapUp(TapUpDetails details, Size renderedSize) {
    final callback = widget.onPlaceTap;
    if (callback == null) return;

    final vp = widget.bundle.viewport;
    // GestureDetector sits inside InteractiveViewer's transformed child, so
    // localPosition is already in rendered map coordinates.
    final mapX = details.localPosition.dx * (vp.width / renderedSize.width);
    final mapY = details.localPosition.dy * (vp.height / renderedSize.height);

    final layers = _effectiveLayers;
    final activeVariants = _effectiveVariants;
    final currentScale = _transform.value.getMaxScaleOnAxis();
    final radius = widget.tapHitRadius / currentScale.clamp(1.0, 100.0);

    String? bestId;
    var bestDist = radius;

    for (final layer in widget.bundle.layers) {
      if (layer.kind != BibleMapLayerKind.point || !layers.contains(layer.id)) {
        continue;
      }
      for (final point in layer.points) {
        if (!widget.showUncertain && point.confidence.isUncertain) continue;
        if (point.group != null) {
          final sel = activeVariants[point.group] ??
              widget.bundle.variants[point.group]?.defaultOption ??
              'all';
          if (sel != 'all' && sel != point.variant) continue;
        }
        final dist = (Offset(point.x, point.y) - Offset(mapX, mapY)).distance;
        if (dist <= bestDist) {
          bestDist = dist;
          bestId = point.id;
        }
      }
    }

    if (bestId != null) {
      callback(bestId);
    }
  }

  @override
  Widget build(BuildContext context) {
    final vp = widget.bundle.viewport;
    final aspectRatio = vp.width / vp.height;

    return ColoredBox(
      color: widget.theme.background,
      child: InteractiveViewer(
        transformationController: _transform,
        minScale: widget.minScale,
        maxScale: widget.maxScale,
        boundaryMargin: const EdgeInsets.all(64),
        child: Center(
          child: AspectRatio(
            aspectRatio: aspectRatio,
            child: LayoutBuilder(
              builder: (context, constraints) {
                final size = Size(constraints.maxWidth, constraints.maxHeight);
                return GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTapUp: (details) => _handleTapUp(details, size),
                  child: CustomPaint(
                    size: size,
                    painter: BibleMapPainter(
                      compiled: _compiled,
                      textCache: _textCache,
                      translations: widget.translations,
                      fallbackTranslations: widget.fallbackTranslations,
                      theme: widget.theme,
                      visibleLayers: _effectiveLayers,
                      showUncertain: widget.showUncertain,
                      strictCertainty: widget.strictCertainty,
                      variants: _effectiveVariants,
                      showFurniture: widget.showFurniture,
                      labelScale: _labelScale,
                      fontFamily: widget.fontFamily,
                    ),
                    foregroundPainter: _SelectionOverlayPainter(
                      bundle: widget.bundle,
                      selectedPlaceId: widget.selectedPlaceId,
                      color: widget.theme.roadStroke,
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

/// Lightweight foreground painter for the active selection highlight ring so
/// tapping a place never triggers a full map repaint.
class _SelectionOverlayPainter extends CustomPainter {
  const _SelectionOverlayPainter({
    required this.bundle,
    required this.selectedPlaceId,
    required this.color,
  });

  final BibleMapBundle bundle;
  final String? selectedPlaceId;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final id = selectedPlaceId;
    if (id == null) return;

    final vp = bundle.viewport;
    final scaleX = size.width / vp.width;
    final scaleY = size.height / vp.height;

    BibleMapPointFeature? hit;
    for (final layer in bundle.layers) {
      if (layer.kind != BibleMapLayerKind.point) continue;
      for (final p in layer.points) {
        if (p.id == id) {
          hit = p;
          break;
        }
      }
      if (hit != null) break;
    }
    if (hit == null) return;

    final r = bundle.typography.markerRadius(hit.importance) + 5;
    canvas.save();
    canvas.scale(scaleX, scaleY);
    canvas.drawCircle(
      Offset(hit.x, hit.y),
      r,
      Paint()
        ..color = color.withAlpha((0.35 * 255).round())
        ..style = PaintingStyle.fill,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _SelectionOverlayPainter oldDelegate) {
    return oldDelegate.bundle != bundle ||
        oldDelegate.selectedPlaceId != selectedPlaceId ||
        oldDelegate.color != color;
  }
}
