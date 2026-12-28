import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bible_maps/flutter_bible_maps.dart';

void main() {
  runApp(const BibleMapsExampleApp());
}

class BibleMapsExampleApp extends StatelessWidget {
  const BibleMapsExampleApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Public Domain Bible Maps (CC0)',
      theme: ThemeData(useMaterial3: true, colorSchemeSeed: Colors.brown),
      home: const MapViewerPage(),
    );
  }
}

class MapViewerPage extends StatefulWidget {
  const MapViewerPage({super.key});

  @override
  State<MapViewerPage> createState() => _MapViewerPageState();
}

class _MapViewerPageState extends State<MapViewerPage> {
  List<String> _mapIds = const [];
  List<String> _themeIds = const [];
  List<Map<String, dynamic>> _languages = const [];

  String? _mapId;
  String _themeId = 'app-light';
  String _lang = 'en';

  final Map<String, BibleMapBundle> _bundles = {};
  final Map<String, BibleMapTheme> _themes = {};
  final Map<String, BibleMapTranslations> _translations = {};

  Set<String> _visibleLayers = {};
  Map<String, String> _variants = {};
  bool _showUncertain = true;
  bool _strictCertainty = false;
  String? _selectedPlaceId;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadManifest();
  }

  Future<void> _loadManifest() async {
    try {
      final raw = await rootBundle.loadString('assets/manifest.json');
      final manifest = jsonDecode(raw) as Map<String, dynamic>;
      final mapIds = (manifest['maps'] as List<dynamic>).cast<String>();
      final themeIds = (manifest['themes'] as List<dynamic>).cast<String>();
      final languages = (manifest['languages'] as List<dynamic>)
          .cast<Map<String, dynamic>>();

      await _ensureTranslations('en');
      await _ensureTheme(_themeId);
      final initialMap = mapIds.first;
      final bundle = await _ensureBundle(initialMap);

      setState(() {
        _mapIds = mapIds;
        _themeIds = themeIds;
        _languages = languages;
        _mapId = initialMap;
        _visibleLayers = Set.of(bundle.defaultVisibleLayers);
        _variants = Map.of(bundle.defaultVariants);
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  Future<BibleMapBundle> _ensureBundle(String id) async {
    if (_bundles.containsKey(id)) return _bundles[id]!;
    final raw = await rootBundle.loadString('assets/bundles/$id.bundle.json');
    final bundle = BibleMapBundle.fromJsonString(raw);
    _bundles[id] = bundle;
    return bundle;
  }

  Future<BibleMapTheme> _ensureTheme(String id) async {
    if (_themes.containsKey(id)) return _themes[id]!;
    final raw = await rootBundle.loadString('assets/themes/$id.json');
    final theme = BibleMapTheme.fromJsonString(raw);
    _themes[id] = theme;
    return theme;
  }

  Future<BibleMapTranslations> _ensureTranslations(String lang) async {
    if (_translations.containsKey(lang)) return _translations[lang]!;
    final raw = await rootBundle.loadString('assets/i18n/$lang.json');
    final tr = BibleMapTranslations.fromJsonString(raw);
    _translations[lang] = tr;
    return tr;
  }

  Future<void> _selectMap(String id) async {
    final bundle = await _ensureBundle(id);
    setState(() {
      _mapId = id;
      _visibleLayers = Set.of(bundle.defaultVisibleLayers);
      _variants = Map.of(bundle.defaultVariants);
      _selectedPlaceId = null;
    });
  }

  Future<void> _selectTheme(String id) async {
    await _ensureTheme(id);
    setState(() => _themeId = id);
  }

  Future<void> _selectLanguage(String lang) async {
    await _ensureTranslations(lang);
    setState(() => _lang = lang);
  }

  void _onPlaceTap(String placeId) {
    final bundle = _bundles[_mapId];
    final tr = _translations[_lang];
    final en = _translations['en'];
    if (bundle == null || tr == null) return;

    setState(() => _selectedPlaceId = placeId);
    final name = tr.placeName(placeId, bundle.era, fallback: en);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$name ($placeId)'),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_error != null) {
      return Scaffold(body: Center(child: Text('Failed to load map: $_error')));
    }

    final bundle = _bundles[_mapId!]!;
    final theme = _themes[_themeId]!;
    final tr = _translations[_lang]!;
    final en = _translations['en'];

    return Scaffold(
      appBar: AppBar(
        title: Text(tr.mapTitle(bundle.id)),
        actions: [
          if (_mapIds.length > 1)
            DropdownButton<String>(
              value: _mapId,
              underline: const SizedBox.shrink(),
              items: _mapIds
                  .map((id) => DropdownMenuItem(value: id, child: Text(tr.mapTitle(id))))
                  .toList(),
              onChanged: (v) {
                if (v != null) _selectMap(v);
              },
            ),
          Builder(
            builder: (context) => IconButton(
              icon: const Icon(Icons.layers),
              tooltip: tr.uiLabel('ui_layers', en),
              onPressed: () => Scaffold.of(context).openEndDrawer(),
            ),
          ),
        ],
      ),
      endDrawer: Drawer(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(tr.uiLabel('ui_theme', en),
                  style: Theme.of(context).textTheme.titleSmall),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: _themeId,
                items: _themeIds
                    .map(
                      (id) => DropdownMenuItem(
                        value: id,
                        child: Text(tr.uiLabel('theme_$id', en)),
                      ),
                    )
                    .toList(),
                onChanged: (v) {
                  if (v != null) _selectTheme(v);
                },
              ),
              const SizedBox(height: 16),
              Text(tr.uiLabel('ui_language', en),
                  style: Theme.of(context).textTheme.titleSmall),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: _lang,
                items: _languages
                    .map(
                      (l) => DropdownMenuItem(
                        value: l['code'] as String,
                        child: Text(l['name'] as String),
                      ),
                    )
                    .toList(),
                onChanged: (v) {
                  if (v != null) _selectLanguage(v);
                },
              ),
              const Divider(height: 28),
              Text(tr.uiLabel('ui_layers', en),
                  style: Theme.of(context).textTheme.titleSmall),
              for (final layer in bundle.layers)
                if (layer.id != 'water_bg' && !layer.future)
                  CheckboxListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text(tr.uiLabel('layer_${layer.id}', en)),
                    value: _visibleLayers.contains(layer.id),
                    onChanged: (checked) {
                      setState(() {
                        if (checked ?? false) {
                          _visibleLayers.add(layer.id);
                        } else {
                          _visibleLayers.remove(layer.id);
                        }
                      });
                    },
                  ),
              const Divider(height: 28),
              SwitchListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                title: Text(tr.uiLabel('show_uncertain', en)),
                value: _showUncertain,
                onChanged: (v) => setState(() => _showUncertain = v),
              ),
              SwitchListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                title: Text(tr.uiLabel('strict_certainty', en)),
                value: _strictCertainty,
                onChanged: (v) => setState(() => _strictCertainty = v),
              ),
              if (bundle.variants.isNotEmpty) ...[
                const Divider(height: 28),
                Text(tr.uiLabel('ui_hypotheses', en),
                    style: Theme.of(context).textTheme.titleSmall),
                for (final entry in bundle.variants.entries) ...[
                  const SizedBox(height: 12),
                  Text(tr.uiLabel('variant_group_${entry.key}', en)),
                  DropdownButtonFormField<String>(
                    value: _variants[entry.key] ?? entry.value.defaultOption,
                    items: entry.value.options
                        .map(
                          (opt) => DropdownMenuItem(
                            value: opt,
                            child: Text(tr.uiLabel('variant_$opt', en)),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) {
                        setState(() => _variants[entry.key] = v);
                      }
                    },
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
      body: BibleMapWidget(
        bundle: bundle,
        translations: tr,
        fallbackTranslations: en,
        theme: theme,
        visibleLayers: _visibleLayers,
        showUncertain: _showUncertain,
        strictCertainty: _strictCertainty,
        variants: _variants,
        selectedPlaceId: _selectedPlaceId,
        onPlaceTap: _onPlaceTap,
      ),
    );
  }
}
