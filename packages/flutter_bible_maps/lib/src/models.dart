import 'dart:convert';
import 'dart:ui';

/// Four-tier historical confidence rating for biblical places, borders and routes.
enum BibleMapConfidence {
  high,
  moderate,
  disputed,
  traditional;

  static BibleMapConfidence fromJson(String? value) {
    return switch (value) {
      'moderate' => BibleMapConfidence.moderate,
      'disputed' => BibleMapConfidence.disputed,
      'traditional' => BibleMapConfidence.traditional,
      _ => BibleMapConfidence.high,
    };
  }

  /// True for locations or routes with major scholarly disagreement or tradition only.
  bool get isUncertain =>
      this == BibleMapConfidence.disputed ||
      this == BibleMapConfidence.traditional;
}

/// Physical horizontal text alignment relative to the label anchor point.
enum BibleMapAnchor {
  left,
  center,
  right;

  static BibleMapAnchor fromJson(String value) {
    return switch (value) {
      'center' => BibleMapAnchor.center,
      'right' => BibleMapAnchor.right,
      _ => BibleMapAnchor.left,
    };
  }
}

/// Exact 2-line wrap rule shared with TypeScript (`docs/BUNDLE_FORMAT.md`).
List<String> splitTwoLines(String raw) {
  final text = raw.trim();
  if (!text.contains(' ')) return [text];
  final parenIdx = text.indexOf(' (');
  if (parenIdx > 0) {
    final tail = text.substring(parenIdx + 1).trim();
    if (tail == '(?)' || tail == '(؟)') {
      final head = text.substring(0, parenIdx).trim();
      if (!head.contains(' ')) return [text];
    } else {
      return [text.substring(0, parenIdx).trim(), tail];
    }
  }
  final mid = text.length / 2;
  var bestIdx = -1;
  var bestDist = double.infinity;
  for (var i = 0; i < text.length; i++) {
    if (text[i] == ' ') {
      final dist = (i - mid).abs();
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  if (bestIdx == -1) return [text];
  return [
    text.substring(0, bestIdx).trim(),
    text.substring(bestIdx + 1).trim(),
  ];
}

/// Localized uncertainty question mark (`؟` for Arabic, `?` otherwise).
String uncertainQuestionMark(String lang) => lang == 'ar' ? '؟' : '?';

/// Avoid ugly double parentheses like `"Emmaus (Nicopolis) (?)"`.
String uncertainTag(String name, [String lang = 'en']) {
  final q = uncertainQuestionMark(lang);
  return name.endsWith(')') ? '$name$q' : '$name ($q)';
}

class BibleMapLabelPos {
  const BibleMapLabelPos({
    required this.x,
    required this.y,
    required this.anchor,
    this.rotation,
    this.twoLine = false,
  });

  final double x;
  final double y;
  final BibleMapAnchor anchor;
  final double? rotation;
  final bool twoLine;

  factory BibleMapLabelPos.fromJson(Map<String, dynamic> json) {
    return BibleMapLabelPos(
      x: (json['x'] as num).toDouble(),
      y: (json['y'] as num).toDouble(),
      anchor: BibleMapAnchor.fromJson(json['anchor'] as String),
      rotation: (json['rotation'] as num?)?.toDouble(),
      twoLine: (json['twoLine'] as bool?) ?? false,
    );
  }
}

class BibleMapPolygonFeature {
  const BibleMapPolygonFeature({
    required this.id,
    required this.d,
    required this.confidence,
    this.fillIndex,
  });

  final String id;
  final String d;
  final BibleMapConfidence confidence;
  final int? fillIndex;

  factory BibleMapPolygonFeature.fromJson(Map<String, dynamic> json) {
    return BibleMapPolygonFeature(
      id: json['id'] as String,
      d: json['d'] as String,
      confidence: BibleMapConfidence.fromJson(json['confidence'] as String?),
      fillIndex: json['fillIndex'] as int?,
    );
  }
}

class BibleMapLineFeature {
  const BibleMapLineFeature({
    required this.id,
    required this.d,
    required this.confidence,
    this.group,
    this.variant,
    this.direction,
    this.riverClass,
  });

  final String id;
  final String d;
  final BibleMapConfidence confidence;
  final String? group;
  final String? variant;
  final String? direction;
  final String? riverClass;

  factory BibleMapLineFeature.fromJson(Map<String, dynamic> json) {
    return BibleMapLineFeature(
      id: json['id'] as String,
      d: json['d'] as String,
      confidence: BibleMapConfidence.fromJson(json['confidence'] as String?),
      group: json['group'] as String?,
      variant: json['variant'] as String?,
      direction: json['direction'] as String?,
      riverClass: json['riverClass'] as String?,
    );
  }
}

class BibleMapPointFeature {
  const BibleMapPointFeature({
    required this.id,
    required this.x,
    required this.y,
    required this.category,
    required this.importance,
    required this.confidence,
    required this.label,
    this.group,
    this.variant,
  });

  final String id;
  final double x;
  final double y;
  final String category;
  final int importance;
  final BibleMapConfidence confidence;
  final String? group;
  final String? variant;
  final BibleMapLabelPos label;

  factory BibleMapPointFeature.fromJson(Map<String, dynamic> json) {
    return BibleMapPointFeature(
      id: json['id'] as String,
      x: (json['x'] as num).toDouble(),
      y: (json['y'] as num).toDouble(),
      category: json['category'] as String,
      importance: json['importance'] as int,
      confidence: BibleMapConfidence.fromJson(json['confidence'] as String?),
      group: json['group'] as String?,
      variant: json['variant'] as String?,
      label: BibleMapLabelPos.fromJson(json['label'] as Map<String, dynamic>),
    );
  }
}

class BibleMapLabelFeature {
  const BibleMapLabelFeature({
    required this.id,
    required this.x,
    required this.y,
    required this.style,
    required this.ns,
    this.importance,
    required this.confidence,
    required this.label,
  });

  final String id;
  final double x;
  final double y;
  final String style; // 'region' | 'water'
  final String ns; // 'places' | 'regions'
  final int? importance;
  final BibleMapConfidence confidence;
  final BibleMapLabelPos label;

  factory BibleMapLabelFeature.fromJson(Map<String, dynamic> json) {
    return BibleMapLabelFeature(
      id: json['id'] as String,
      x: (json['x'] as num).toDouble(),
      y: (json['y'] as num).toDouble(),
      style: json['style'] as String,
      ns: json['ns'] as String,
      importance: json['importance'] as int?,
      confidence: BibleMapConfidence.fromJson(json['confidence'] as String?),
      label: BibleMapLabelPos.fromJson(json['label'] as Map<String, dynamic>),
    );
  }
}

enum BibleMapLayerKind {
  background,
  polygon,
  line,
  point,
  label;

  static BibleMapLayerKind fromJson(String value) {
    return switch (value) {
      'background' => BibleMapLayerKind.background,
      'polygon' => BibleMapLayerKind.polygon,
      'line' => BibleMapLayerKind.line,
      'point' => BibleMapLayerKind.point,
      'label' => BibleMapLayerKind.label,
      _ => throw FormatException('Unknown layer kind: $value'),
    };
  }
}

class BibleMapLegendItem {
  const BibleMapLegendItem({
    required this.key,
    required this.symbol,
    this.group,
    this.direction,
  });

  final String key;
  final String symbol;
  final String? group;
  final String? direction;

  factory BibleMapLegendItem.fromJson(Map<String, dynamic> json) {
    return BibleMapLegendItem(
      key: json['key'] as String,
      symbol: json['symbol'] as String,
      group: json['group'] as String?,
      direction: json['direction'] as String?,
    );
  }
}

class BibleMapEmpireStyle {
  const BibleMapEmpireStyle({
    required this.fill,
    required this.stroke,
    required this.opacity,
    this.dash = const [],
    this.strokeWidth = 1.5,
  });

  final Color fill;
  final Color stroke;
  final double opacity;
  final List<double> dash;
  final double strokeWidth;

  factory BibleMapEmpireStyle.fromJson(Map<String, dynamic> json) {
    return BibleMapEmpireStyle(
      fill: _parseHexColor(json['fill'] as String),
      stroke: _parseHexColor(json['stroke'] as String),
      opacity: (json['opacity'] as num).toDouble(),
      dash: _parseDash(json['dash'] as String?),
      strokeWidth: (json['strokeWidth'] as num?)?.toDouble() ?? 1.5,
    );
  }
}

class BibleMapLayer {
  const BibleMapLayer({
    required this.id,
    required this.kind,
    this.role,
    required this.defaultVisible,
    this.future = false,
    this.innerBorders,
    this.polygons = const [],
    this.lines = const [],
    this.points = const [],
    this.labels = const [],
  });

  final String id;
  final BibleMapLayerKind kind;
  final String? role;
  final bool defaultVisible;
  final bool future;
  final String? innerBorders;
  final List<BibleMapPolygonFeature> polygons;
  final List<BibleMapLineFeature> lines;
  final List<BibleMapPointFeature> points;
  final List<BibleMapLabelFeature> labels;

  factory BibleMapLayer.fromJson(Map<String, dynamic> json) {
    final kind = BibleMapLayerKind.fromJson(json['kind'] as String);
    final raw = (json['features'] as List<dynamic>?) ?? const [];
    return BibleMapLayer(
      id: json['id'] as String,
      kind: kind,
      role: json['role'] as String?,
      defaultVisible: json['defaultVisible'] as bool,
      future: (json['future'] as bool?) ?? false,
      innerBorders: json['innerBorders'] as String?,
      polygons: kind == BibleMapLayerKind.polygon
          ? raw
              .map((e) =>
                  BibleMapPolygonFeature.fromJson(e as Map<String, dynamic>))
              .toList(growable: false)
          : const [],
      lines: kind == BibleMapLayerKind.line
          ? raw
              .map((e) =>
                  BibleMapLineFeature.fromJson(e as Map<String, dynamic>))
              .toList(growable: false)
          : const [],
      points: kind == BibleMapLayerKind.point
          ? raw
              .map((e) =>
                  BibleMapPointFeature.fromJson(e as Map<String, dynamic>))
              .toList(growable: false)
          : const [],
      labels: kind == BibleMapLayerKind.label
          ? raw
              .map((e) =>
                  BibleMapLabelFeature.fromJson(e as Map<String, dynamic>))
              .toList(growable: false)
          : const [],
    );
  }
}

class BibleMapTypography {
  const BibleMapTypography({
    required this.placeSizes,
    required this.regionSize,
    required this.waterSize,
    required this.markerRadii,
  });

  final Map<int, double> placeSizes;
  final double regionSize;
  final double waterSize;
  final Map<int, double> markerRadii;

  double placeSize(int importance) => placeSizes[importance] ?? 11.5;
  double markerRadius(int importance) => markerRadii[importance] ?? 3.0;

  factory BibleMapTypography.fromJson(Map<String, dynamic> json) {
    final place = json['place'] as Map<String, dynamic>;
    final marker = json['marker'] as Map<String, dynamic>;
    return BibleMapTypography(
      placeSizes: {
        1: (place['1'] as num).toDouble(),
        2: (place['2'] as num).toDouble(),
        3: (place['3'] as num).toDouble(),
      },
      regionSize: (json['region'] as num).toDouble(),
      waterSize: (json['water'] as num).toDouble(),
      markerRadii: {
        1: (marker['1'] as num).toDouble(),
        2: (marker['2'] as num).toDouble(),
        3: (marker['3'] as num).toDouble(),
      },
    );
  }
}

class BibleMapVariantGroup {
  const BibleMapVariantGroup({
    required this.options,
    required this.defaultOption,
  });

  final List<String> options;
  final String defaultOption;

  factory BibleMapVariantGroup.fromJson(Map<String, dynamic> json) {
    return BibleMapVariantGroup(
      options: (json['options'] as List<dynamic>)
          .map((e) => e as String)
          .toList(growable: false),
      defaultOption: json['default'] as String,
    );
  }
}

class BibleMapScaleUnit {
  const BibleMapScaleUnit({required this.value, required this.length});

  final double value;
  final double length;

  String get formattedValue =>
      value == value.roundToDouble() ? value.toInt().toString() : value.toString();

  factory BibleMapScaleUnit.fromJson(Map<String, dynamic> json) {
    return BibleMapScaleUnit(
      value: (json['value'] as num).toDouble(),
      length: (json['length'] as num).toDouble(),
    );
  }
}

class BibleMapGraticuleTick {
  const BibleMapGraticuleTick({
    required this.edge,
    required this.pos,
    required this.label,
  });

  final String edge; // 'top' | 'bottom' | 'left' | 'right'
  final double pos;
  final String label;

  factory BibleMapGraticuleTick.fromJson(Map<String, dynamic> json) {
    return BibleMapGraticuleTick(
      edge: json['edge'] as String,
      pos: (json['pos'] as num).toDouble(),
      label: json['label'] as String,
    );
  }
}

class BibleMapFurniture {
  const BibleMapFurniture({
    required this.titleOffset,
    required this.northArrowOffset,
    required this.scaleBarOffset,
    required this.scaleKm,
    required this.scaleMi,
    required this.legendRect,
    this.graticuleTicks = const [],
  });

  final Offset titleOffset;
  final Offset northArrowOffset;
  final Offset scaleBarOffset;
  final BibleMapScaleUnit scaleKm;
  final BibleMapScaleUnit scaleMi;
  final Rect legendRect;
  final List<BibleMapGraticuleTick> graticuleTicks;

  factory BibleMapFurniture.fromJson(Map<String, dynamic> json) {
    final title = json['title'] as Map<String, dynamic>;
    final arrow = json['northArrow'] as Map<String, dynamic>;
    final bar = json['scaleBar'] as Map<String, dynamic>;
    final legend = json['legend'] as Map<String, dynamic>;
    final rawTicks = (json['graticuleTicks'] as List<dynamic>?) ?? const [];
    return BibleMapFurniture(
      titleOffset: Offset(
        (title['x'] as num).toDouble(),
        (title['y'] as num).toDouble(),
      ),
      northArrowOffset: Offset(
        (arrow['x'] as num).toDouble(),
        (arrow['y'] as num).toDouble(),
      ),
      scaleBarOffset: Offset(
        (bar['x'] as num).toDouble(),
        (bar['y'] as num).toDouble(),
      ),
      scaleKm: BibleMapScaleUnit.fromJson(bar['km'] as Map<String, dynamic>),
      scaleMi: BibleMapScaleUnit.fromJson(bar['mi'] as Map<String, dynamic>),
      legendRect: Rect.fromLTWH(
        (legend['x'] as num).toDouble(),
        (legend['y'] as num).toDouble(),
        (legend['width'] as num).toDouble(),
        (legend['height'] as num).toDouble(),
      ),
      graticuleTicks: rawTicks
          .map((e) => BibleMapGraticuleTick.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
    );
  }
}

/// Pre-projected vector map bundle produced by `scripts/build-bundles.ts`.
class BibleMapBundle {
  const BibleMapBundle({
    required this.id,
    required this.era,
    required this.viewport,
    required this.scaleMetersPerUnit,
    required this.typography,
    required this.variants,
    required this.furniture,
    this.legendItems = const [],
    required this.layers,
  });

  final String id;
  final String era;
  final Size viewport;
  final double scaleMetersPerUnit;
  final BibleMapTypography typography;
  final Map<String, BibleMapVariantGroup> variants;
  final BibleMapFurniture furniture;
  final List<BibleMapLegendItem> legendItems;
  final List<BibleMapLayer> layers;

  Set<String> get defaultVisibleLayers => {
        for (final layer in layers)
          if (layer.defaultVisible) layer.id,
      };

  Map<String, String> get defaultVariants => {
        for (final entry in variants.entries) entry.key: entry.value.defaultOption,
      };

  factory BibleMapBundle.fromJson(Map<String, dynamic> json) {
    final vp = json['viewport'] as Map<String, dynamic>;
    final rawVariants = (json['variants'] as Map<String, dynamic>?) ?? const {};
    return BibleMapBundle(
      id: json['id'] as String,
      era: json['era'] as String,
      viewport: Size(
        (vp['width'] as num).toDouble(),
        (vp['height'] as num).toDouble(),
      ),
      scaleMetersPerUnit: (json['scaleMetersPerUnit'] as num).toDouble(),
      typography: BibleMapTypography.fromJson(
        json['typography'] as Map<String, dynamic>,
      ),
      variants: rawVariants.map(
        (key, value) => MapEntry(
          key,
          BibleMapVariantGroup.fromJson(value as Map<String, dynamic>),
        ),
      ),
      furniture: BibleMapFurniture.fromJson(
        json['furniture'] as Map<String, dynamic>,
      ),
      legendItems: ((json['legendItems'] as List<dynamic>?) ?? const [])
          .map((e) => BibleMapLegendItem.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      layers: (json['layers'] as List<dynamic>)
          .map((e) => BibleMapLayer.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
    );
  }

  factory BibleMapBundle.fromJsonString(String source) =>
      BibleMapBundle.fromJson(jsonDecode(source) as Map<String, dynamic>);
}

/// Decoupled translations loaded from `i18n/<lang>.json`.
class BibleMapTranslations {
  const BibleMapTranslations({
    required this.lang,
    required this.isRtl,
    required this.name,
    required this.maps,
    required this.places,
    required this.regions,
    required this.ui,
  });

  final String lang;
  final bool isRtl;
  final String name;
  final Map<String, String> maps;
  final Map<String, dynamic> places;
  final Map<String, dynamic> regions;
  final Map<String, String> ui;

  TextDirection get textDirection =>
      isRtl ? TextDirection.rtl : TextDirection.ltr;

  String mapTitle(String mapId) => maps[mapId] ?? mapId;

  String uiLabel(String key, [BibleMapTranslations? fallback]) =>
      ui[key] ?? fallback?.ui[key] ?? key;

  String placeName(
    String id,
    String era, {
    BibleMapTranslations? fallback,
    bool useShort = false,
  }) =>
      _resolve(places[id], era, useShort: useShort) ??
      _resolve(fallback?.places[id], era, useShort: useShort) ??
      id;

  String regionName(String id, String era, [BibleMapTranslations? fallback]) =>
      _resolve(regions[id], era) ?? _resolve(fallback?.regions[id], era) ?? id;

  static String? _resolve(dynamic entry, String era, {bool useShort = false}) {
    if (entry == null) return null;
    if (entry is String) return entry;
    if (entry is Map<String, dynamic>) {
      if (useShort && entry['short'] is String) return entry['short'] as String;
      final eras = entry['eras'] as Map<String, dynamic>?;
      final override = eras?[era];
      if (override is String) return override;
      final def = entry['default'];
      if (def is String) return def;
    }
    return null;
  }

  factory BibleMapTranslations.fromJson(Map<String, dynamic> json) {
    final meta = json['_meta'] as Map<String, dynamic>;
    final rawMaps = (json['maps'] as Map<String, dynamic>?) ?? const {};
    final rawUi = (json['ui'] as Map<String, dynamic>?) ?? const {};
    return BibleMapTranslations(
      lang: meta['lang'] as String,
      isRtl: meta['dir'] == 'rtl',
      name: meta['name'] as String,
      maps: rawMaps.map(
        (key, value) => MapEntry(key, (value as Map<String, dynamic>)['title'] as String),
      ),
      places: Map<String, dynamic>.from(
        (json['places'] as Map<String, dynamic>?) ?? const {},
      ),
      regions: Map<String, dynamic>.from(
        (json['regions'] as Map<String, dynamic>?) ?? const {},
      ),
      ui: rawUi.map((key, value) => MapEntry(key, value as String)),
    );
  }

  factory BibleMapTranslations.fromJsonString(String source) =>
      BibleMapTranslations.fromJson(jsonDecode(source) as Map<String, dynamic>);
}

Color _parseHexColor(String hex) {
  final cleaned = hex.trim().replaceFirst('#', '');
  if (cleaned.length == 3) {
    final expanded = cleaned.split('').map((c) => '$c$c').join();
    return Color(int.parse('FF$expanded', radix: 16));
  }
  if (cleaned.length == 6) {
    return Color(int.parse('FF$cleaned', radix: 16));
  }
  if (cleaned.length == 8) {
    return Color(int.parse(cleaned, radix: 16));
  }
  throw FormatException('Unsupported hex color: $hex');
}

List<double> _parseDash(String? dash) {
  if (dash == null || dash.trim().isEmpty) return const [];
  return dash
      .trim()
      .split(RegExp(r'[\s,]+'))
      .map(double.parse)
      .toList(growable: false);
}

/// Visual styling tokens loaded from `themes/<theme>.json`.
class BibleMapTheme {
  const BibleMapTheme({
    required this.id,
    required this.name,
    required this.isPrint,
    required this.background,
    required this.landFill,
    required this.landStroke,
    required this.landStrokeWidth,
    required this.lakeFill,
    required this.lakeStroke,
    required this.lakeStrokeWidth,
    this.waterlineStroke,
    this.waterlineWidth = 0.0,
    this.waterlineOpacity = 0.0,
    required this.riverStroke,
    required this.riverStrokeWidth,
    this.riverTributaryWidth,
    required this.regionFills,
    required this.regionOpacity,
    required this.regionStroke,
    required this.regionStrokeWidth,
    required this.regionStrokeDash,
    this.routeColors = const {},
    this.routeDashes = const {},
    this.empireColors = const {},
    required this.modernBorderStroke,
    required this.modernBorderStrokeWidth,
    required this.modernBorderDash,
    required this.roadStroke,
    required this.roadStrokeWidth,
    this.roadCasing,
    this.roadCasingWidth = 0.0,
    required this.roadDash,
    required this.roadUncertainDash,
    required this.markerFill,
    required this.markerStroke,
    required this.markerStrokeWidth,
    required this.markerHollowFill,
    required this.markerHollowStroke,
    required this.mountainFill,
    required this.mountainStroke,
    required this.labelFill,
    required this.labelHalo,
    required this.labelHaloWidth,
    required this.regionLabelFill,
    required this.regionLabelOpacity,
    required this.regionLabelLetterSpacing,
    this.regionLabelUppercase = false,
    required this.waterLabelFill,
    this.waterLabelHalo,
    required this.uiText,
    required this.uiPanel,
    required this.uiPanelStroke,
    required this.uiPanelOpacity,
    this.uiTitlePanel = false,
    this.frameStroke,
    this.frameStrokeWidth = 1.0,
    this.frameInset = 0.0,
    this.frameOuterBg,
    this.frameDouble = false,
  });

  final String id;
  final String name;
  final bool isPrint;
  final Color background;
  final Color landFill;
  final Color landStroke;
  final double landStrokeWidth;
  final Color lakeFill;
  final Color lakeStroke;
  final double lakeStrokeWidth;
  final Color? waterlineStroke;
  final double waterlineWidth;
  final double waterlineOpacity;
  final Color riverStroke;
  final double riverStrokeWidth;
  final double? riverTributaryWidth;
  final List<Color> regionFills;
  final double regionOpacity;
  final Color? regionStroke;
  final double regionStrokeWidth;
  final List<double> regionStrokeDash;
  final Map<String, Color> routeColors;
  final Map<String, List<double>> routeDashes;
  final Map<String, BibleMapEmpireStyle> empireColors;
  final Color modernBorderStroke;
  final double modernBorderStrokeWidth;
  final List<double> modernBorderDash;
  final Color roadStroke;
  final double roadStrokeWidth;
  final Color? roadCasing;
  final double roadCasingWidth;
  final List<double> roadDash;
  final List<double> roadUncertainDash;
  final Color markerFill;
  final Color markerStroke;
  final double markerStrokeWidth;
  final Color markerHollowFill;
  final Color markerHollowStroke;
  final Color mountainFill;
  final Color mountainStroke;
  final Color labelFill;
  final Color labelHalo;
  final double labelHaloWidth;
  final Color regionLabelFill;
  final double regionLabelOpacity;
  final double regionLabelLetterSpacing;
  final bool regionLabelUppercase;
  final Color waterLabelFill;
  final Color? waterLabelHalo;
  final Color uiText;
  final Color uiPanel;
  final Color uiPanelStroke;
  final double uiPanelOpacity;
  final bool uiTitlePanel;
  final Color? frameStroke;
  final double frameStrokeWidth;
  final double frameInset;
  final Color? frameOuterBg;
  final bool frameDouble;

  factory BibleMapTheme.fromJson(Map<String, dynamic> json) {
    final land = json['land'] as Map<String, dynamic>;
    final lakes = json['lakes'] as Map<String, dynamic>;
    final waterline = json['waterline'] as Map<String, dynamic>?;
    final rivers = json['rivers'] as Map<String, dynamic>;
    final regions = json['regions'] as Map<String, dynamic>;
    final borders = json['modernBorders'] as Map<String, dynamic>;
    final roads = json['roads'] as Map<String, dynamic>;
    final marker = json['marker'] as Map<String, dynamic>;
    final mountain = json['mountain'] as Map<String, dynamic>;
    final label = json['label'] as Map<String, dynamic>;
    final regionLabel = json['regionLabel'] as Map<String, dynamic>;
    final waterLabel = json['waterLabel'] as Map<String, dynamic>;
    final ui = json['ui'] as Map<String, dynamic>;
    final frame = json['frame'] as Map<String, dynamic>?;

    return BibleMapTheme(
      id: json['id'] as String,
      name: json['name'] as String,
      isPrint: (json['print'] as bool?) ?? false,
      background: _parseHexColor(json['background'] as String),
      landFill: _parseHexColor(land['fill'] as String),
      landStroke: _parseHexColor(land['stroke'] as String),
      landStrokeWidth: (land['strokeWidth'] as num).toDouble(),
      lakeFill: _parseHexColor(lakes['fill'] as String),
      lakeStroke: _parseHexColor(lakes['stroke'] as String),
      lakeStrokeWidth: (lakes['strokeWidth'] as num).toDouble(),
      waterlineStroke: waterline == null
          ? null
          : _parseHexColor(waterline['stroke'] as String),
      waterlineWidth: (waterline?['width'] as num?)?.toDouble() ?? 0.0,
      waterlineOpacity: (waterline?['opacity'] as num?)?.toDouble() ?? 0.0,
      riverStroke: _parseHexColor(rivers['stroke'] as String),
      riverStrokeWidth: (rivers['strokeWidth'] as num).toDouble(),
      riverTributaryWidth: (rivers['tributaryWidth'] as num?)?.toDouble(),
      regionFills: (regions['fills'] as List<dynamic>)
          .map((e) => _parseHexColor(e as String))
          .toList(growable: false),
      regionOpacity: (regions['opacity'] as num).toDouble(),
      regionStroke: regions['stroke'] == null
          ? null
          : _parseHexColor(regions['stroke'] as String),
      regionStrokeWidth: (regions['strokeWidth'] as num).toDouble(),
      regionStrokeDash: _parseDash(regions['strokeDash'] as String?),
      routeColors: ((json['routeColors'] as Map<String, dynamic>?) ?? const {})
          .map((k, v) => MapEntry(k, _parseHexColor(v as String))),
      routeDashes: ((json['routeDashes'] as Map<String, dynamic>?) ?? const {})
          .map((k, v) => MapEntry(k, _parseDash(v as String?))),
      empireColors: ((json['empireColors'] as Map<String, dynamic>?) ?? const {})
          .map((k, v) => MapEntry(k, BibleMapEmpireStyle.fromJson(v as Map<String, dynamic>))),
      modernBorderStroke: _parseHexColor(borders['stroke'] as String),
      modernBorderStrokeWidth: (borders['strokeWidth'] as num).toDouble(),
      modernBorderDash: _parseDash(borders['dash'] as String?),
      roadStroke: _parseHexColor(roads['stroke'] as String),
      roadStrokeWidth: (roads['strokeWidth'] as num).toDouble(),
      roadCasing: roads['casing'] == null
          ? null
          : _parseHexColor(roads['casing'] as String),
      roadCasingWidth: (roads['casingWidth'] as num?)?.toDouble() ?? 0.0,
      roadDash: _parseDash(roads['dash'] as String?),
      roadUncertainDash: _parseDash(roads['uncertainDash'] as String?),
      markerFill: _parseHexColor(marker['fill'] as String),
      markerStroke: _parseHexColor(marker['stroke'] as String),
      markerStrokeWidth: (marker['strokeWidth'] as num).toDouble(),
      markerHollowFill: _parseHexColor(marker['hollowFill'] as String),
      markerHollowStroke: _parseHexColor(marker['hollowStroke'] as String),
      mountainFill: _parseHexColor(mountain['fill'] as String),
      mountainStroke: _parseHexColor(mountain['stroke'] as String),
      labelFill: _parseHexColor(label['fill'] as String),
      labelHalo: _parseHexColor(label['halo'] as String),
      labelHaloWidth: (label['haloWidth'] as num).toDouble(),
      regionLabelFill: _parseHexColor(regionLabel['fill'] as String),
      regionLabelOpacity: (regionLabel['opacity'] as num).toDouble(),
      regionLabelLetterSpacing: (regionLabel['letterSpacing'] as num).toDouble(),
      regionLabelUppercase: (regionLabel['uppercase'] as bool?) ?? false,
      waterLabelFill: _parseHexColor(waterLabel['fill'] as String),
      waterLabelHalo: waterLabel['halo'] == null
          ? null
          : _parseHexColor(waterLabel['halo'] as String),
      uiText: _parseHexColor(ui['text'] as String),
      uiPanel: _parseHexColor(ui['panel'] as String),
      uiPanelStroke: _parseHexColor(ui['panelStroke'] as String),
      uiPanelOpacity: (ui['panelOpacity'] as num).toDouble(),
      uiTitlePanel: (ui['titlePanel'] as bool?) ?? false,
      frameStroke: frame == null
          ? null
          : _parseHexColor(frame['stroke'] as String),
      frameStrokeWidth: (frame?['strokeWidth'] as num?)?.toDouble() ?? 1.0,
      frameInset: (frame?['inset'] as num?)?.toDouble() ?? 0.0,
      frameOuterBg: frame?['outerBg'] == null
          ? null
          : _parseHexColor(frame!['outerBg'] as String),
      frameDouble: (frame?['double'] as bool?) ?? false,
    );
  }

  factory BibleMapTheme.fromJsonString(String source) =>
      BibleMapTheme.fromJson(jsonDecode(source) as Map<String, dynamic>);
}
