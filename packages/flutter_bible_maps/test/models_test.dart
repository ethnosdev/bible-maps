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

  test('splitTwoLines splits near string midpoint', () {
    expect(splitTwoLines('Dead Sea'), ['Dead', 'Sea']);
    expect(splitTwoLines('Sea of Galilee'), ['Sea of', 'Galilee']);
    expect(splitTwoLines('Bethany beyond the Jordan'), [
      'Bethany beyond',
      'the Jordan',
    ]);
    expect(splitTwoLines('Jerusalem'), ['Jerusalem']);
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
      ],
    });

    expect(bundle.defaultVisibleLayers, {'water_bg', 'routes', 'major_places'});
    expect(bundle.defaultVariants, {'emmaus': 'nicopolis'});

    final route = bundle.layers[1].lines.single;
    expect(route.group, 'journey_1');
    expect(route.variant, 'standard');
    expect(route.direction, 'forward');

    final jerusalem = bundle.layers.last.points.single;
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
      'rivers': {'stroke': '#649ec2', 'strokeWidth': 1.8},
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
      'regionLabel': {'fill': '#5a5140', 'opacity': 0.8, 'letterSpacing': 3},
      'waterLabel': {'fill': '#3f7ea3'},
      'ui': {'text': '#222222', 'panel': '#ffffff', 'panelStroke': '#b8ae98', 'panelOpacity': 0.85},
    });

    expect(theme.regionStroke, isNull);
    expect(theme.regionStrokeDash, isEmpty);
    expect(theme.routeColors['journey_1'], const Color(0xFFB8472A));
    expect(theme.roadDash, isEmpty);
    expect(theme.roadUncertainDash, [5.0, 3.5]);
    expect(theme.modernBorderDash, [1.0, 3.0, 6.0, 3.0]);
  });
}
