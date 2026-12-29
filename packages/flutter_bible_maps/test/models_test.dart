import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';
import 'package:flutter_bible_maps/flutter_bible_maps.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('resolves era-specific place name overrides and fallback', () {
    final tr = BibleMapTranslations.fromJson({
      '_meta': {'lang': 'en', 'dir': 'ltr', 'name': 'English'},
      'maps': {
        'nt-palestine': {'title': 'Judea and Galilee in the Time of Jesus'},
      },
      'places': {
        'jerusalem': 'Jerusalem',
        'sea_of_galilee': {
          'default': 'Sea of Galilee',
          'eras': {
            'twelve-tribes': 'Sea of Chinnereth',
            'nt-palestine': 'Sea of Galilee',
          },
        },
      },
      'regions': {'galilee': 'Galilee'},
      'ui': {'legend_title': 'Legend'},
    });

    expect(tr.placeName('jerusalem', 'nt-palestine'), 'Jerusalem');
    expect(tr.placeName('sea_of_galilee', 'twelve-tribes'), 'Sea of Chinnereth');
    expect(tr.placeName('sea_of_galilee', 'pauls-journeys'), 'Sea of Galilee');
    expect(tr.regionName('galilee', 'nt-palestine'), 'Galilee');
    expect(tr.mapTitle('nt-palestine'), 'Judea and Galilee in the Time of Jesus');
    expect(tr.placeName('missing', 'nt-palestine'), 'missing');
  });

  test('parses BibleMapConfidence uncertainty helper', () {
    expect(BibleMapConfidence.fromJson('high').isUncertain, isFalse);
    expect(BibleMapConfidence.fromJson('moderate').isUncertain, isFalse);
    expect(BibleMapConfidence.fromJson('disputed').isUncertain, isTrue);
    expect(BibleMapConfidence.fromJson('traditional').isUncertain, isTrue);
    expect(BibleMapConfidence.fromJson(null), BibleMapConfidence.high);
  });

  test('splitTwoLines splits near string midpoint and keeps parenthetical qualifiers intact', () {
    expect(splitTwoLines('Dead Sea'), ['Dead', 'Sea']);
    expect(splitTwoLines('Sea of Galilee'), ['Sea of', 'Galilee']);
    expect(splitTwoLines('Bethany beyond the Jordan'), [
      'Bethany beyond',
      'the Jordan',
    ]);
    expect(splitTwoLines('Jerusalem'), ['Jerusalem']);
    expect(splitTwoLines('Cana (Kafr Kanna)?'), ['Cana', '(Kafr Kanna)?']);
    expect(splitTwoLines('Cana (?)'), ['Cana (?)']);
    expect(splitTwoLines('قانا (؟)'), ['قانا (؟)']);
    expect(splitTwoLines('Emmaus (Nicopolis)?'), ['Emmaus', '(Nicopolis)?']);
  });

  test('uncertainTag localizes Arabic question mark and avoids double parentheses', () {
    expect(uncertainTag('قانا', 'ar'), 'قانا (؟)');
    expect(uncertainTag('Cana (Kafr Kanna)', 'en'), 'Cana (Kafr Kanna)?');
    expect(uncertainTag('Cana', 'en'), 'Cana (?)');
  });

  test('BibleMapTranslations.placeName honors useShort flag', () {
    final tr = BibleMapTranslations.fromJson({
      '_meta': {'lang': 'en', 'dir': 'ltr', 'name': 'English'},
      'maps': <String, dynamic>{},
      'places': {
        'cana_kafr_kanna': {
          'default': 'Cana (Kafr Kanna)',
          'short': 'Cana',
        },
      },
      'regions': <String, dynamic>{},
      'ui': <String, dynamic>{},
    });

    expect(tr.placeName('cana_kafr_kanna', 'nt-palestine', useShort: true), 'Cana');
    expect(
      tr.placeName('cana_kafr_kanna', 'nt-palestine', useShort: false),
      'Cana (Kafr Kanna)',
    );
  });

  test('parses BibleMapBundle defaults, physical anchors, rotation, twoLine, and route metadata', () {
    final bundle = BibleMapBundle.fromJson({
      'id': 'nt-palestine',
      'era': 'nt-palestine',
      'viewport': {'width': 1000, 'height': 1250},
      'bounds': {'west': 33.8, 'east': 36.6, 'south': 30.8, 'north': 33.7},
      'scaleMetersPerUnit': 267.5,
      'typography': {
        'place': {'1': 15, '2': 13, '3': 11.5},
        'region': 17,
        'water': 13.5,
        'marker': {'1': 5, '2': 4, '3': 3},
      },
      'variants': {
        'emmaus': {
          'options': ['nicopolis', 'qubeibeh', 'motza', 'all'],
          'default': 'nicopolis',
        },
      },
      'furniture': {
        'title': {'x': 28, 'y': 44},
        'northArrow': {'x': 946, 'y': 76},
        'scaleBar': {
          'x': 28,
          'y': 1196,
          'km': {'value': 50, 'length': 186.9},
          'mi': {'value': 25, 'length': 150.4},
        },
        'legend': {'x': 748, 'y': 1026, 'width': 232, 'height': 196},
        'graticuleTicks': [
          {'edge': 'left', 'pos': 410.5, 'label': '32°N'},
        ],
      },
      'layers': [
        {'id': 'water_bg', 'kind': 'background', 'defaultVisible': true},
        {
          'id': 'routes',
          'kind': 'line',
          'defaultVisible': true,
          'features': [
            {
              'id': 'paul_1',
              'd': 'M0,0L100,100',
              'group': 'journey_1',
              'variant': 'standard',
              'direction': 'forward',
              'riverClass': 'tributary',
            },
          ],
        },
        {
          'id': 'major_places',
          'kind': 'point',
          'defaultVisible': true,
          'features': [
            {
              'id': 'jerusalem',
              'x': 512.4,
              'y': 784.2,
              'category': 'city',
              'importance': 1,
              'label': {
                'x': 504.4,
                'y': 788.2,
                'anchor': 'right',
                'rotation': -45,
                'twoLine': true,
              },
            },
          ],
        },
        {
          'id': 'water_labels',
          'kind': 'label',
          'defaultVisible': true,
          'features': [
            {
              'id': 'river_yarmuk',
              'x': 751.8,
              'y': 428.3,
              'style': 'water',
              'ns': 'places',
              'importance': 3,
              'label': {'x': 751.8, 'y': 418.3, 'anchor': 'center'},
            },
          ],
        },
      ],
    });

    expect(bundle.defaultVisibleLayers, {'water_bg', 'routes', 'major_places', 'water_labels'});
    expect(bundle.defaultVariants, {'emmaus': 'nicopolis'});
    expect(bundle.furniture.graticuleTicks, hasLength(1));
    expect(bundle.furniture.graticuleTicks.single.edge, 'left');
    expect(bundle.furniture.graticuleTicks.single.label, '32°N');
    expect(bundle.layers.last.labels.single.importance, 3);

    final route = bundle.layers[1].lines.single;
    expect(route.group, 'journey_1');
    expect(route.variant, 'standard');
    expect(route.direction, 'forward');
    expect(route.riverClass, 'tributary');

    final jerusalem = bundle.layers[2].points.single;
    expect(jerusalem.id, 'jerusalem');
    expect(jerusalem.label.anchor, BibleMapAnchor.right);
    expect(jerusalem.label.rotation, -45);
    expect(jerusalem.label.twoLine, isTrue);
  });

  test('parses BibleMapTheme nullable regionStroke, routeColors, and dash arrays', () {
    final theme = BibleMapTheme.fromJson({
      'id': 'app-light',
      'name': 'App Light',
      'print': false,
      'fontFamily': 'sans-serif',
      'background': '#cde2ee',
      'land': {'fill': '#f7f2e7', 'stroke': '#b8ae98', 'strokeWidth': 0.8},
      'lakes': {'fill': '#cde2ee', 'stroke': '#7aa8c4', 'strokeWidth': 0.9},
      'waterline': {'stroke': '#8ab9d6', 'width': 7, 'opacity': 0.3},
      'rivers': {'stroke': '#649ec2', 'strokeWidth': 1.8, 'tributaryWidth': 1.1},
      'regions': {
        'fills': ['#e9b9a3'],
        'opacity': 0.42,
        'stroke': null,
        'strokeWidth': 0,
        'strokeDash': '',
      },
      'routeColors': {
        'journey_1': '#b8472a',
      },
      'modernBorders': {'stroke': '#a46a6a', 'strokeWidth': 1, 'dash': '1 3 6 3'},
      'roads': {'stroke': '#9c6239', 'strokeWidth': 1.35, 'dash': null, 'uncertainDash': '5 3.5'},
      'marker': {
        'fill': '#2b2b2b',
        'stroke': '#ffffff',
        'strokeWidth': 1.2,
        'hollowFill': '#ffffff',
        'hollowStroke': '#2b2b2b',
      },
      'mountain': {'fill': '#8a6f4d', 'stroke': '#4d3c27'},
      'label': {'fill': '#222222', 'halo': '#fffdf6', 'haloWidth': 3},
      'regionLabel': {'fill': '#5a5140', 'opacity': 0.8, 'letterSpacing': 3, 'uppercase': true},
      'waterLabel': {'fill': '#3f7ea3'},
      'ui': {'text': '#222222', 'panel': '#ffffff', 'panelStroke': '#b8ae98', 'panelOpacity': 0.85},
      'frame': {'stroke': '#9c927d', 'strokeWidth': 1, 'inset': 6},
    });

    expect(theme.regionStroke, isNull);
    expect(theme.waterlineStroke, const Color(0xFF8AB9D6));
    expect(theme.waterlineWidth, 7.0);
    expect(theme.waterlineOpacity, 0.3);
    expect(theme.regionStrokeDash, isEmpty);
    expect(theme.routeColors['journey_1'], const Color(0xFFB8472A));
    expect(theme.roadDash, isEmpty);
    expect(theme.roadUncertainDash, [5.0, 3.5]);
    expect(theme.modernBorderDash, [1.0, 3.0, 6.0, 3.0]);
    expect(theme.riverTributaryWidth, 1.1);
    expect(theme.regionLabelUppercase, isTrue);
    expect(theme.frameStroke, const Color(0xFF9C927D));
    expect(theme.frameStrokeWidth, 1.0);
    expect(theme.frameInset, 6.0);
  });

  test('BibleMapPainter paints real nt-palestine bundle in LTR and RTL all-variants mode', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/nt-palestine.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final light = BibleMapTheme.fromJsonString(
      File('../../themes/app-light.json').readAsStringSync(),
    );
    final dark = BibleMapTheme.fromJsonString(
      File('../../themes/app-dark.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final regions = bundle.layers.firstWhere((l) => l.id == 'regions');
    expect(regions.innerBorders, isNotNull);
    expect(regions.innerBorders, isNotEmpty);

    expect(printBw.roadCasing, const Color(0xFF444444));
    expect(printBw.roadCasingWidth, 2.3);
    expect(printBw.uiTitlePanel, isTrue);
    expect(printBw.frameOuterBg, const Color(0xFFFFFFFF));
    expect(printBw.frameDouble, isTrue);

    expect(printColor.uiTitlePanel, isTrue);
    expect(printColor.frameOuterBg, const Color(0xFFFFFFFF));
    expect(printColor.frameDouble, isTrue);

    expect(dark.waterLabelHalo, const Color(0xFF172431));

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(
      BibleMapTranslations tr,
      BibleMapTheme theme,
      Map<String, String> variants,
    ) {
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: variants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: bundle.defaultVisibleLayers,
        variants: variants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, light, bundle.defaultVariants);
    smokePaint(en, dark, bundle.defaultVariants);
    smokePaint(en, printColor, bundle.defaultVariants);
    smokePaint(ar, printBw, const {'cana': 'all', 'emmaus': 'all'});
  });

  test('parses Phase 2.0 legendItems, layer.role, theme.routeDashes, and theme.empireColors', () {
    final bundle = BibleMapBundle.fromJson({
      'id': 'test-map',
      'era': 'test-map',
      'viewport': {'width': 1250, 'height': 800},
      'bounds': {'west': 10, 'east': 38, 'south': 30, 'north': 43},
      'scaleMetersPerUnit': 2000,
      'typography': {
        'place': {'1': 13, '2': 11.5, '3': 10.5},
        'region': 12.5,
        'water': 13,
        'marker': {'1': 4.5, '2': 3.5, '3': 2.5},
      },
      'variants': <String, dynamic>{},
      'furniture': {
        'title': {'x': 38, 'y': 54},
        'northArrow': {'x': 1188, 'y': 86},
        'scaleBar': {
          'x': 332,
          'y': 730,
          'km': {'value': 200, 'length': 100},
          'mi': {'value': 100, 'length': 80.5},
        },
        'legend': {'x': 36, 'y': 554, 'width': 270, 'height': 214},
      },
      'legendItems': [
        {'key': 'legend_city', 'symbol': 'city'},
        {
          'key': 'legend_journey_1',
          'symbol': 'route',
          'group': 'journey_1',
          'direction': 'forward',
        },
        {'key': 'legend_empire_assyria', 'symbol': 'empire', 'group': 'empire_assyria'},
      ],
      'layers': [
        {
          'id': 'empire_assyria',
          'kind': 'polygon',
          'role': 'empire',
          'defaultVisible': true,
          'features': [
            {'id': 'assyria', 'd': 'M0,0L10,0L10,10L0,10Z'},
          ],
        },
        {
          'id': 'journey_1',
          'kind': 'line',
          'role': 'route',
          'defaultVisible': true,
          'features': [
            {'id': 'leg_1', 'd': 'M0,0L100,100', 'group': 'journey_1', 'direction': 'forward'},
          ],
        },
      ],
    });

    expect(bundle.legendItems, hasLength(3));
    expect(bundle.legendItems[1].symbol, 'route');
    expect(bundle.legendItems[1].group, 'journey_1');
    expect(bundle.legendItems[1].direction, 'forward');
    expect(bundle.layers[0].role, 'empire');
    expect(bundle.layers[1].role, 'route');

    final bw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );
    expect(bw.routeDashes['journey_1'], isEmpty);
    expect(bw.routeDashes['journey_2'], [8.0, 4.0]);
    expect(bw.routeDashes['journey_3'], [2.5, 3.0]);
    expect(bw.routeDashes['voyage_rome'], [8.0, 3.0, 1.5, 3.0]);
    expect(bw.empireColors['empire_assyria']?.fill, const Color(0xFFB8B8B8));
    expect(bw.empireColors['empire_babylon']?.dash, [7.0, 3.5]);
    expect(bw.empireColors['empire_persia']?.opacity, 0.14);
  });

  test('BibleMapPainter smoke-paints pauls-journeys bundle in en and ar', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/pauls-journeys.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(BibleMapTranslations tr, BibleMapTheme theme) {
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: bundle.defaultVariants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: bundle.defaultVisibleLayers,
        variants: bundle.defaultVariants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, printColor);
    smokePaint(en, printBw);
    smokePaint(ar, printColor);
  });

  test('BibleMapPainter smoke-paints exodus bundle across themes, RTL, and variant filter', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/exodus.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(
      BibleMapTranslations tr,
      BibleMapTheme theme, {
      Map<String, String>? variants,
    }) {
      final activeVariants = variants ?? bundle.defaultVariants;
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: activeVariants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: bundle.defaultVisibleLayers,
        variants: activeVariants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, printColor);
    smokePaint(en, printBw);
    smokePaint(ar, printColor);
    smokePaint(en, printColor, variants: const {'exodus_route': 'exodus_midian'});
  });

  test('BibleMapPainter smoke-paints twelve-tribes bundle with Cities of Refuge across themes and RTL', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/twelve-tribes.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final he = BibleMapTranslations.fromJsonString(
      File('../../i18n/he.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final refugeLayer =
        bundle.layers.firstWhere((l) => l.id == 'cities_of_refuge');
    expect(refugeLayer.role, 'refuge');
    expect(refugeLayer.points, hasLength(6));

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(BibleMapTranslations tr, BibleMapTheme theme) {
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: bundle.defaultVariants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: bundle.defaultVisibleLayers,
        variants: bundle.defaultVariants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, printColor);
    smokePaint(en, printBw);
    smokePaint(he, printColor);
    smokePaint(ar, printBw);
  });

  test('BibleMapPainter smoke-paints monarchy bundle with Royal Capitals and United Monarchy overlay', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/monarchy.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final he = BibleMapTranslations.fromJsonString(
      File('../../i18n/he.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final capitalsLayer = bundle.layers.firstWhere((l) => l.id == 'capitals');
    expect(capitalsLayer.role, 'capital');
    expect(capitalsLayer.points, hasLength(7));

    final unitedLayer =
        bundle.layers.firstWhere((l) => l.id == 'united_monarchy');
    expect(unitedLayer.role, 'empire');
    expect(unitedLayer.defaultVisible, isTrue);

    expect(printColor.empireColors['united_monarchy']?.strokeWidth, 2.0);

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(
      BibleMapTranslations tr,
      BibleMapTheme theme, {
      Set<String>? visibleLayers,
    }) {
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: bundle.defaultVariants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: visibleLayers ?? bundle.defaultVisibleLayers,
        variants: bundle.defaultVariants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, printColor);
    smokePaint(en, printBw);
    smokePaint(he, printColor);
    smokePaint(ar, printBw);
    smokePaint(
      en,
      printColor,
      visibleLayers: {...bundle.defaultVisibleLayers}..remove('united_monarchy'),
    );
    smokePaint(
      en,
      printColor,
      visibleLayers: {...bundle.defaultVisibleLayers}..remove('regions'),
    );
  });

  test('BibleMapPainter smoke-paints ancient-near-east bundle with borderless regions and Abraham migration route', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/ancient-near-east.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final he = BibleMapTranslations.fromJsonString(
      File('../../i18n/he.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final regionsLayer = bundle.layers.firstWhere((l) => l.id == 'regions');
    expect(regionsLayer.polygons, hasLength(7));
    expect(regionsLayer.innerBorders, isNull);

    final routeLayer =
        bundle.layers.firstWhere((l) => l.id == 'patriarchs_route');
    expect(routeLayer.role, 'route');
    expect(routeLayer.defaultVisible, isTrue);
    expect(routeLayer.lines, hasLength(3));

    expect(printBw.routeDashes['patriarchs_route'], [7.0, 3.5]);

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(
      BibleMapTranslations tr,
      BibleMapTheme theme, {
      Set<String>? visibleLayers,
    }) {
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: bundle.defaultVariants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: visibleLayers ?? bundle.defaultVisibleLayers,
        variants: bundle.defaultVariants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, printColor);
    smokePaint(en, printBw);
    smokePaint(he, printColor);
    smokePaint(ar, printBw);
    smokePaint(
      en,
      printColor,
      visibleLayers: {...bundle.defaultVisibleLayers}..remove('patriarchs_route'),
    );
    smokePaint(
      en,
      printColor,
      visibleLayers: {...bundle.defaultVisibleLayers}..remove('regions'),
    );
  });

  test('BibleMapPainter smoke-paints ot-empires bundle with 3 nested empires, 7 capitals, and exile/return routes', () {
    final bundle = BibleMapBundle.fromJsonString(
      File('../../dist/bundles/ot-empires.bundle.json').readAsStringSync(),
    );
    final en = BibleMapTranslations.fromJsonString(
      File('../../i18n/en.json').readAsStringSync(),
    );
    final he = BibleMapTranslations.fromJsonString(
      File('../../i18n/he.json').readAsStringSync(),
    );
    final ar = BibleMapTranslations.fromJsonString(
      File('../../i18n/ar.json').readAsStringSync(),
    );
    final printColor = BibleMapTheme.fromJsonString(
      File('../../themes/print-color.json').readAsStringSync(),
    );
    final printBw = BibleMapTheme.fromJsonString(
      File('../../themes/print-bw.json').readAsStringSync(),
    );

    final layerIds = bundle.layers.map((l) => l.id).toList();
    final iPersia = layerIds.indexOf('empire_persia');
    final iAssyria = layerIds.indexOf('empire_assyria');
    final iBabylon = layerIds.indexOf('empire_babylon');
    expect(iPersia, greaterThanOrEqualTo(0));
    expect(iAssyria, greaterThan(iPersia));
    expect(iBabylon, greaterThan(iAssyria));

    for (final id in ['empire_persia', 'empire_assyria', 'empire_babylon']) {
      final layer = bundle.layers.firstWhere((l) => l.id == id);
      expect(layer.role, 'empire');
      expect(layer.defaultVisible, isTrue);
    }

    final exAssyria = bundle.layers.firstWhere((l) => l.id == 'exile_assyria');
    final exBabylon = bundle.layers.firstWhere((l) => l.id == 'exile_babylon');
    final retExiles = bundle.layers.firstWhere((l) => l.id == 'return_exiles');
    expect(exAssyria.role, 'route');
    expect(exAssyria.defaultVisible, isTrue);
    expect(exBabylon.role, 'route');
    expect(exBabylon.defaultVisible, isTrue);
    expect(retExiles.role, 'route');
    expect(retExiles.defaultVisible, isFalse);

    final capitals = bundle.layers.firstWhere((l) => l.id == 'capitals');
    expect(capitals.role, 'capital');
    expect(capitals.points, hasLength(7));

    expect(printBw.routeDashes['exile_assyria'], [6.0, 3.0]);
    expect(printBw.routeDashes['exile_babylon'], [9.0, 3.0, 1.5, 3.0]);
    expect(printBw.routeDashes['return_exiles'], [3.0, 3.5]);

    final compiled = CompiledBibleMap(bundle);

    void smokePaint(
      BibleMapTranslations tr,
      BibleMapTheme theme, {
      Set<String>? visibleLayers,
    }) {
      final textCache = BibleMapTextCache.build(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        showUncertain: true,
        strictCertainty: false,
        variants: bundle.defaultVariants,
      );
      final painter = BibleMapPainter(
        compiled: compiled,
        textCache: textCache,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: visibleLayers ?? bundle.defaultVisibleLayers,
        variants: bundle.defaultVariants,
      );
      final recorder = ui.PictureRecorder();
      final canvas = ui.Canvas(recorder);
      painter.paint(canvas, bundle.viewport);
      final picture = recorder.endRecording();
      picture.dispose();
    }

    smokePaint(en, printColor);
    smokePaint(en, printBw);
    smokePaint(he, printColor);
    smokePaint(ar, printBw);
    final persiaReturn = {...bundle.defaultVisibleLayers}
      ..remove('empire_assyria')
      ..remove('empire_babylon')
      ..remove('exile_assyria')
      ..remove('exile_babylon')
      ..add('return_exiles');
    smokePaint(en, printColor, visibleLayers: persiaReturn);
  });
}
