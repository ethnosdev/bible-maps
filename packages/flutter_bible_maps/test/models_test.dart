import 'package:flutter_bible_maps/flutter_bible_maps.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('resolves era-specific place name overrides and fallback', () {
    final tr = BibleMapTranslations.fromJson({
      '_meta': {'lang': 'en', 'dir': 'ltr', 'name': 'English'},
      'maps': {
        'nt-palestine': {'title': 'Palestine in the Time of Jesus'},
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
    expect(tr.mapTitle('nt-palestine'), 'Palestine in the Time of Jesus');
    expect(tr.placeName('missing', 'nt-palestine'), 'missing');
  });

  test('parses BibleMapConfidence uncertainty helper', () {
    expect(BibleMapConfidence.fromJson('high').isUncertain, isFalse);
    expect(BibleMapConfidence.fromJson('moderate').isUncertain, isFalse);
    expect(BibleMapConfidence.fromJson('disputed').isUncertain, isTrue);
    expect(BibleMapConfidence.fromJson('traditional').isUncertain, isTrue);
    expect(BibleMapConfidence.fromJson(null), BibleMapConfidence.high);
  });

  test('parses BibleMapBundle defaults and variants', () {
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
          'options': ['qubeibeh', 'nicopolis', 'motza', 'all'],
          'default': 'qubeibeh',
        },
      },
      'furniture': {
        'title': {'x': 28, 'y': 44},
        'northArrow': {'x': 945, 'y': 60},
        'scaleBar': {
          'x': 28,
          'y': 1196,
          'km': {'value': 50, 'length': 186.9},
          'mi': {'value': 25, 'length': 150.4},
        },
        'legend': {'x': 748, 'y': 1048, 'width': 232, 'height': 174},
      },
      'layers': [
        {'id': 'water_bg', 'kind': 'background', 'defaultVisible': true},
        {
          'id': 'modern_borders',
          'kind': 'line',
          'defaultVisible': false,
          'features': [],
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
              'label': {'x': 504.4, 'y': 788.2, 'anchor': 'end'},
            },
          ],
        },
      ],
    });

    expect(bundle.defaultVisibleLayers, {'water_bg', 'major_places'});
    expect(bundle.defaultVariants, {'emmaus': 'qubeibeh'});
    expect(bundle.layers.last.points.single.id, 'jerusalem');
  });

  test('parses BibleMapTheme hex colors and dash arrays', () {
    final theme = BibleMapTheme.fromJson({
      'id': 'app-light',
      'name': 'App Light',
      'print': false,
      'fontFamily': 'sans-serif',
      'background': '#cde2ee',
      'land': {'fill': '#f7f2e7', 'stroke': '#b8ae98', 'strokeWidth': 0.8},
      'lakes': {'fill': '#cde2ee', 'stroke': '#8db2c8', 'strokeWidth': 0.8},
      'rivers': {'stroke': '#8db2c8', 'strokeWidth': 1.4},
      'regions': {
        'fills': ['#e9b9a3'],
        'opacity': 0.5,
        'stroke': '#9c927c',
        'strokeWidth': 1,
        'strokeDash': '7 4',
      },
      'modernBorders': {'stroke': '#a46a6a', 'strokeWidth': 1, 'dash': '1 3 6 3'},
      'roads': {'stroke': '#a35a28', 'strokeWidth': 2, 'dash': null, 'uncertainDash': '6 4'},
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

    expect(theme.regionStrokeDash, [7.0, 4.0]);
    expect(theme.roadDash, isEmpty);
    expect(theme.roadUncertainDash, [6.0, 4.0]);
    expect(theme.modernBorderDash, [1.0, 3.0, 6.0, 3.0]);
  });
}
