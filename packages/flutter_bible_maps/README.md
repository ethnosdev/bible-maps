# flutter_bible_maps

Minimal, offline-ready Flutter widget for rendering Public Domain (CC0) Bible maps from pre-projected `.bundle.json`, `i18n/<lang>.json`, and `themes/<theme>.json` files.

Zero heavy GIS dependencies and zero tile servers: everything renders natively via `CustomPainter` inside an `InteractiveViewer`.

## Usage

```dart
BibleMapWidget(
  bundle: bundle,
  translations: translations,
  fallbackTranslations: englishTranslations,
  theme: theme,
  visibleLayers: visibleLayers,
  showUncertain: true,
  variants: {'emmaus': 'qubeibeh'},
  onPlaceTap: (placeId) {
    // Open study notes or verses for placeId.
  },
)
```

## Example app

From the repository root, run `npm run sync:assets` to refresh `example/assets/`, then:

```sh
cd packages/flutter_bible_maps/example
flutter pub get
flutter run
```

## Verification

```sh
cd packages/flutter_bible_maps
flutter analyze
flutter test
```
