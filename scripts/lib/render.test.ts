import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  estimateTitleWidth,
  formatNum,
  qMark,
  renderSvg,
  routeArrows,
  splitTwoLines,
  svgAnchor,
  uncertainTag,
} from "./render.js";
import { Bundle, I18n, Theme } from "./schemas.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const loadJson = (rel: string) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));

test("splitTwoLines preserves bare (?) and (؟) on one line while wrapping qualifiers", () => {
  assert.deepEqual(splitTwoLines("Cana (?)"), ["Cana (?)"]);
  assert.deepEqual(splitTwoLines("قانا (؟)"), ["قانا (؟)"]);
  assert.deepEqual(splitTwoLines("Cana (Kafr Kanna)?"), ["Cana", "(Kafr Kanna)?"]);
  assert.deepEqual(splitTwoLines("Emmaus (Nicopolis)?"), ["Emmaus", "(Nicopolis)?"]);
  assert.deepEqual(splitTwoLines("Bethany beyond the Jordan"), [
    "Bethany beyond",
    "the Jordan",
  ]);
  assert.deepEqual(splitTwoLines("Dead Sea"), ["Dead", "Sea"]);
  assert.deepEqual(splitTwoLines("Jerusalem"), ["Jerusalem"]);
});

test("uncertainTag and qMark localize Arabic punctuation and avoid double parentheses", () => {
  assert.equal(qMark("en"), "?");
  assert.equal(qMark("ar"), "؟");
  assert.equal(uncertainTag("Cana", "en"), "Cana (?)");
  assert.equal(uncertainTag("Cana (Kafr Kanna)", "en"), "Cana (Kafr Kanna)?");
  assert.equal(uncertainTag("قانا", "ar"), "قانا (؟)");
});

test("svgAnchor maps physical anchors cleanly for LTR and RTL", () => {
  assert.equal(svgAnchor("left", false), "start");
  assert.equal(svgAnchor("right", false), "end");
  assert.equal(svgAnchor("center", false), "middle");
  assert.equal(svgAnchor("left", true), "end");
  assert.equal(svgAnchor("right", true), "start");
  assert.equal(svgAnchor("center", true), "middle");
});

test("routeArrows emits chevron paths for forward, backward, and both directions", () => {
  assert.equal(routeArrows("M0,0 L120,0", "forward", "#000", 2).length, 1);
  assert.equal(routeArrows("M0,0 L40,0", "backward", "#000", 2).length, 1);
  assert.equal(routeArrows("M0,0 L40,0", "both", "#000", 2).length, 2);
  assert.equal(routeArrows("M0,0 L10,0", "forward", "#000", 2).length, 0);
  // length scaling
  assert.equal(routeArrows("M0,0 L800,0", "forward", "#000", 2).length, 5);
  assert.equal(routeArrows("M0,0 L2000,0", "forward", "#000", 2).length, 8);
  // marker avoidance nudging & skipping
  const nudged = routeArrows("M0,0 L300,0", "forward", "#000", 2, [[100, 0]]);
  assert.equal(nudged.length, 2, "chevron near marker should nudge instead of disappear when room exists");
  assert.ok(!nudged.some((p) => p.includes("M95,")), "nudged chevron must clear marker at x=100");
  const skipped = routeArrows("M0,0 L30,0", "forward", "#000", 2, [[15, 0]]);
  assert.equal(skipped.length, 0, "chevron with no clear offset near marker should be skipped");
  // optional white halo stroke
  assert.equal(routeArrows("M0,0 L120,0", "forward", "#000", 2, [], "#ffffff").length, 2);
});

test("OVERALL_PLAN WP-3: formatNum, estimateTitleWidth, onWater halo, regionLabel halo, leader, byLang, routeCasing, inlandBorderOnly, graticule ticks", () => {
  assert.equal(formatNum(250, "ar"), "٢٥٠");
  assert.equal(formatNum("150", "en"), "150");
  assert.equal(formatNum(0, "ar"), "٠");

  assert.ok(estimateTitleWidth("New Testament Palestine", "en") > estimateTitleWidth("فلسطين في العهد الجديد", "ar"));
  assert.ok(estimateTitleWidth("MMMM", "en") > estimateTitleWidth("iiii", "en"));

  const en = I18n.parse(loadJson("i18n/en.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const baseTheme = Theme.parse(loadJson("themes/print-color.json"));
  const testTheme = Theme.parse({
    ...baseTheme,
    routeCasing: { stroke: "#ffffff", widthAdd: 2 },
    regionLabel: { ...baseTheme.regionLabel, halo: "#fcf9ee", haloWidth: 2.5, haloOpacity: 0.7 },
    waterLabel: { fill: "#1f5f8a", halo: "#b9d7ea" },
    ui: { ...baseTheme.ui, leaderStroke: "#333333" },
  });
  const miniBundle = Bundle.parse({
    id: "nt-palestine",
    era: "nt",
    viewport: { width: 400, height: 300 },
    bounds: { west: 34, east: 36, south: 31, north: 33 },
    scaleMetersPerUnit: 1000,
    typography: { place: { "1": 12, "2": 10, "3": 9 }, region: 13, water: 10, marker: { "1": 4, "2": 3, "3": 2.5 } },
    variants: {},
    furniture: {
      title: { x: 40, y: 40 },
      northArrow: { x: 360, y: 60 },
      scaleBar: { x: 40, y: 240, km: { value: 50, length: 50 }, mi: { value: 30, length: 48 } },
      legend: { x: 200, y: 120, width: 170, height: 140 },
      graticuleTicks: [
        { edge: "left", pos: 150, label: "32°N" },
        { edge: "top", pos: 200, label: "35°E" },
      ],
    },
    legendItems: [
      { key: "legend_city", symbol: "city" },
      { key: "legend_uncertain", symbol: "uncertain" },
      { key: "legend_site", symbol: "site" },
      { key: "legend_route_j1", symbol: "route", group: "journey_1", direction: "forward" },
    ],
    layers: [
      { id: "water_bg", kind: "background", defaultVisible: true },
      {
        id: "empire_assyria",
        kind: "polygon",
        role: "empire",
        defaultVisible: true,
        innerBorders: "M50,50 L150,50",
        features: [{ id: "emp1", d: "M50,50 L150,50 L150,150 L50,150 Z" }],
      },
      {
        id: "journey_1",
        kind: "line",
        role: "route",
        defaultVisible: true,
        features: [{ id: "r1", d: "M40,100 L240,100", direction: "forward" }],
      },
      {
        id: "labels",
        kind: "label",
        defaultVisible: true,
        features: [
          { id: "galilee", x: 100, y: 100, style: "region", ns: "regions", label: { x: 100, y: 100, anchor: "center" } },
          { id: "dead_sea", x: 200, y: 200, style: "water", ns: "places", onWater: true, label: { x: 200, y: 200, anchor: "center" } },
          { id: "jordan_river", x: 180, y: 140, style: "water", ns: "places", onWater: false, label: { x: 180, y: 140, anchor: "center" } },
        ],
      },
      {
        id: "major_places",
        kind: "point",
        defaultVisible: true,
        features: [
          {
            id: "jerusalem",
            x: 100,
            y: 120,
            category: "city",
            importance: 1,
            label: {
              x: 112,
              y: 120,
              anchor: "left",
              leader: true,
              byLang: { ar: { x: 80, y: 145, anchor: "right" } },
            },
          },
          {
            id: "cana_kafr_kanna",
            x: 140,
            y: 80,
            category: "town",
            importance: 3,
            confidence: "disputed",
            label: { x: 146, y: 83, anchor: "left" },
          },
        ],
      },
    ],
  });

  const svgEn = renderSvg(miniBundle, en, testTheme);
  assert.ok(svgEn.includes('data-id="empire_assyria-border"'), "inland empire border path should be emitted once");
  assert.ok(svgEn.includes('stroke="none"'), "empire polygon with innerBorders should fill with stroke=none");
  assert.ok(svgEn.includes('data-id="r1-casing"'), "routeCasing should emit casing path before stroke");
  assert.ok(svgEn.includes('stroke="#fcf9ee" stroke-width="2.5" stroke-opacity="0.7"'), "regionLabel halo should render");
  assert.ok(svgEn.includes('data-id="dead_sea" font-style="italic" fill="#1f5f8a" stroke="#b9d7ea"'), "onWater=true uses water halo");
  assert.ok(svgEn.includes(`data-id="jordan_river" font-style="italic" fill="#1f5f8a" stroke="${testTheme.label.halo}"`), "onWater=false uses land halo");
  assert.ok(svgEn.includes('data-id="jerusalem-leader"'), "leader=true should emit leader line");
  assert.ok(svgEn.includes('stroke="#333333"'), "leader core should use ui.leaderStroke");
  assert.ok(svgEn.includes('dominant-baseline="central"'), "graticule ticks should use dominant-baseline=central");
  assert.ok(svgEn.includes('height="120"'), "4-row legend height should be 40 + 4*20 = 120");
  assert.ok(svgEn.includes('text-anchor="center"'.replace("center", "middle")), "title cartouche should center text");

  const svgAr = renderSvg(miniBundle, ar, testTheme, {}, en);
  assert.ok(svgAr.includes('x="80" y="145" text-anchor="start"'), "byLang.ar override should apply");
  assert.ok(svgAr.includes(">٥٠</text>") && svgAr.includes(">٢٥</text>"), "Arabic scale bar should use Arabic-Indic numerals");
  assert.ok(svgAr.includes('x="146" y="83" text-anchor="end" font-size="9" data-id="cana_kafr_kanna"'), "RTL hollow marker +5px hack must be removed");
  assert.ok(svgAr.includes(">؟</text>"), "uncertain legend icon should show Arabic ؟");
});

test("renderSvg disables faux-italic on RTL, includes legend river, rounds floats, and honors short vs all variants", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const light = Theme.parse(loadJson("themes/app-light.json"));

  const svgEn = renderSvg(bundle, en, light);
  assert.ok(svgEn.includes('font-style="italic"'), "LTR should use italic for water/uncertain labels");
  assert.ok(svgEn.includes(">River</text>"), "legend should include River entry");
  assert.ok(svgEn.includes(">Cana (?)</text>"), "default mode uses short variant name");
  assert.ok(!/\d+\.\d{5,}/.test(svgEn), "SVG must not contain unrounded floating-point noise");

  const svgAll = renderSvg(bundle, en, light, { variants: { cana: "all", emmaus: "all" } });
  assert.ok(svgAll.includes("(Kafr Kanna)?"), "Show all mode renders full disambiguated variant name");
  assert.ok(svgAll.includes("(Khirbet Qana)?"), "Show all mode renders alternate variant");

  const svgAr = renderSvg(bundle, ar, light, {}, en);
  assert.ok(!svgAr.includes('font-style="italic"'), "RTL must not apply faux-italic");
  assert.ok(svgAr.includes("أورشليم"), "Arabic NT Palestine uses biblical name أورشليم");
  assert.ok(svgAr.includes("حبرون"), "Arabic NT Palestine uses biblical name حبرون");
  assert.ok(svgAr.includes(">نهر</text>"), "Arabic legend includes River entry");
});

test("renderSvg emits coastal water-lining, scale midpoints, secondary water label sizing, and print graticule ticks", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));

  const svg = renderSvg(bundle, en, printColor);
  const wlStroke = printColor.waterline!.stroke;
  const wlIdx = svg.indexOf(`stroke="${wlStroke}"`);
  const landFillIdx = svg.indexOf(`fill="${printColor.land.fill}"`);
  assert.ok(wlIdx > 0 && landFillIdx > 0 && wlIdx < landFillIdx, "waterline stroke must precede land fill");

  assert.ok(svg.includes(">25</text>"), "50 km scale bar should label midpoint 25");
  assert.ok(svg.includes(">15</text>"), "30 mi scale bar should label midpoint 15");

  const expectedSecondarySize = Number((bundle.typography.water * 0.8).toFixed(1));
  assert.match(
    svg,
    new RegExp(`font-size="${expectedSecondarySize}"[^>]*data-id="river_yarmuk"`),
    "importance=3 water label should render at 0.8x water font size",
  );
  assert.ok(svg.includes('<g id="graticule-ticks">'), "print theme should render neatline graticule ticks");
});

test("renderSvg emits clipPath, double neatline, title cartouche, 3-step waterline, and all graticule labels", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const light = Theme.parse(loadJson("themes/app-light.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.ok(renderSvg(bundle, en, light).includes('<clipPath id="map-clip">'));

  for (const theme of [printColor, printBw]) {
    const svg = renderSvg(bundle, en, theme);
    assert.ok(svg.includes('<clipPath id="map-clip">'), `${theme.id}: missing map-clip`);
    assert.ok(svg.includes('id="page-bg"'), `${theme.id}: missing page-bg`);
    assert.ok(svg.includes('id="map-frame-outer"'), `${theme.id}: missing double neatline`);
    assert.ok(svg.includes('id="title-cartouche"'), `${theme.id}: missing title cartouche`);
    for (const lbl of ["31°N", "32°N", "33°N", "34°E", "35°E", "36°E"]) {
      assert.ok(svg.includes(`>${lbl}</text>`), `${theme.id}: missing graticule label ${lbl}`);
    }
    const wlStroke = theme.waterline!.stroke;
    const landStart = svg.indexOf('<g id="layer-land">');
    const landFillIdx = svg.indexOf(`fill="${theme.land.fill}"`, landStart);
    const wlCount = svg.slice(landStart, landFillIdx).split(`stroke="${wlStroke}"`).length - 1;
    assert.equal(wlCount, 3, `${theme.id}: expected 3 stepped waterline strokes before land fill`);
  }
});

test("print-bw renders interior region borders, cased roads, and legend_region_border while print-color omits it", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  const bwSvg = renderSvg(bundle, en, printBw);
  assert.ok(bwSvg.includes('data-id="region-inner-borders"'), "print-bw should emit region-inner-borders");
  const casingIdx = bwSvg.indexOf('stroke="#444444"');
  const coreIdx = bwSvg.indexOf('stroke="#ffffff"', casingIdx);
  assert.ok(casingIdx > 0 && coreIdx > casingIdx, "print-bw should emit road casing before white core");
  assert.ok(bwSvg.includes(">Region boundary</text>"), "print-bw legend should include Region boundary");

  const colorSvg = renderSvg(bundle, en, printColor);
  assert.ok(!colorSvg.includes(">Region boundary</text>"), "print-color legend should omit Region boundary");
});

test("Hebrew retains region letter-spacing while Arabic uses 0 letter-spacing and larger region font, and river_kishon is excluded", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));

  const heSvg = renderSvg(bundle, he, printColor, {}, en);
  assert.ok(heSvg.includes('letter-spacing="3.5"'), "Hebrew region labels should retain letter-spacing 3.5");

  const arSvg = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(arSvg.includes('letter-spacing="0"'), "Arabic region labels must use letter-spacing 0");
  assert.ok(arSvg.includes(`font-size="${bundle.typography.region + 2}"`), "Arabic region labels should use ty.region + 2");

  const rivers = bundle.layers.find((l) => l.id === "rivers");
  assert.ok(rivers && rivers.kind === "line");
  assert.ok(!rivers.features.some((f) => f.id === "river_kishon"), "nt-palestine bundle must exclude river_kishon");
});

test("Phase 1.10: print-bw legend clears NABATEA in all languages, uses dotted region borders, and fixes Galilee labels", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  for (const tr of [en, es, he, ar]) {
    const svg = renderSvg(bundle, tr, printBw, {}, en);
    const lgMatch = svg.match(/<g id="legend"><rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)"/);
    assert.ok(lgMatch, `${tr._meta.lang}: missing legend rect`);
    const lgY = Number(lgMatch[1]);
    const lgH = Number(lgMatch[2]);
    assert.equal(lgH, 220, `${tr._meta.lang}: 9-row print-bw legend height should be 220`);

    const nabMatch = svg.match(/<text x="[^"]+" y="([^"]+)"[^>]*data-id="nabatea"/);
    assert.ok(nabMatch, `${tr._meta.lang}: missing nabatea label`);
    const nabY = Number(nabMatch[1]);
    assert.ok(
      lgY - nabY >= 8,
      `${tr._meta.lang}: print-bw legend top (${lgY}) must clear nabatea baseline (${nabY}) by >= 8px`,
    );
  }

  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(
    bwEn.includes('data-id="region-inner-borders"') &&
      bwEn.includes('stroke="#555555"') &&
      bwEn.includes('stroke-dasharray="2 3"'),
    "print-bw should render soft dotted interior region borders",
  );
  assert.ok(bwEn.includes('rotate(-68 '), "PHOENICIA should be rotated -68 degrees along the coast");

  const major = bundle.layers.find((l) => l.id === "major_places");
  const minor = bundle.layers.find((l) => l.id === "minor_places");
  const waterLabels = bundle.layers.find((l) => l.id === "water_labels");
  assert.ok(major && major.kind === "point" && minor && minor.kind === "point" && waterLabels && waterLabels.kind === "label");

  const tabor = major.features.find((f) => f.id === "mount_tabor");
  const nain = minor.features.find((f) => f.id === "nain");
  const hula = waterLabels.features.find((f) => f.id === "lake_hula");
  assert.ok(tabor && nain && hula);
  assert.ok(tabor.label.y < nain.label.y, "Mount Tabor label must sit above Nain label, attached to its mountain triangle");
  assert.equal(hula.label.anchor, "left", "Lake Hula label should sit east of Lake Hula, clear of Via Maris");
});

test("Phase 2.1: pauls-journeys renders 4 toggleable directional routes, distinct B&W routeDashes, and dynamic legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/pauls-journeys.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1250);
  assert.equal(bundle.viewport.height, 800);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 8);
  assert.ok(bundle.furniture.scaleBar.km.value >= 200, "wide map scale bar should use >= 200 km");
  assert.ok(bundle.furniture.scaleBar.mi.value >= 100, "wide map scale bar should use >= 100 mi");

  for (const id of ["journey_1", "journey_2", "journey_3", "voyage_rome"]) {
    const layer = bundle.layers.find((l) => l.id === id);
    assert.ok(layer && layer.kind === "line" && layer.role === "route", `missing route layer ${id}`);
  }

  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-journey_1"'));
  assert.ok(colorEn.includes('id="layer-voyage_rome"'));
  assert.ok(colorEn.includes('stroke="#a83318"'), "journey_1 should use print-color red");
  assert.ok(colorEn.includes('stroke="#1d5c85"'), "journey_2 should use print-color blue");
  assert.ok(colorEn.includes('stroke="#2d6a36"'), "journey_3 should use print-color green");
  assert.ok(colorEn.includes('stroke="#68337a"'), "voyage_rome should use print-color purple");
  assert.ok(colorEn.includes(">First Journey (Acts 13–14)</text>"));
  assert.ok(!colorEn.includes(">Ancient road</text>"), "pauls-journeys legend must not include Ancient road");
  assert.ok(colorEn.includes(">Great Sea</text>"), "pauls-journeys must render Great Sea");
  assert.ok(!colorEn.includes("Black Sea"), "pauls-journeys must omit anachronistic Black Sea label");
  const ntEnCheck = renderSvg(Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json")), en, printColor);
  assert.ok(ntEnCheck.includes(">Great Sea</text>"), "nt-palestine must render Great Sea");

  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('stroke-dasharray="8 4"'), "print-bw journey_2 must use long dash");
  assert.ok(bwEn.includes('stroke-dasharray="2 3"'), "print-bw journey_3 must use short dash");
  assert.ok(bwEn.includes('stroke-dasharray="10 3 1.8 3"'), "print-bw voyage_rome must use dash-dot");

  for (const tr of [en, es, he, ar]) {
    const svg = renderSvg(bundle, tr, printBw, {}, en);
    const lgMatch = svg.match(/<g id="legend"><rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)"/);
    assert.ok(lgMatch, `${tr._meta.lang}: missing legend rect`);
    assert.equal(Number(lgMatch[2]), 220, `${tr._meta.lang}: 9-row print-bw legend height should be 220`);
  }

  // Verify individual journey layer toggling works cleanly
  const onlyJ1 = new Set(bundle.layers.filter((l) => l.defaultVisible && !["journey_2", "journey_3", "voyage_rome"].includes(l.id)).map((l) => l.id));
  const svgJ1 = renderSvg(bundle, en, printColor, { visibleLayers: onlyJ1 });
  assert.ok(svgJ1.includes('id="layer-journey_1"'));
  assert.ok(!svgJ1.includes('id="layer-journey_2"'));
});

test("Phase 2.2: exodus renders unified route/Mt. Sinai hypotheses, distinct route dashes, era name override, and 10-row legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/exodus.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1100);
  assert.equal(bundle.viewport.height, 900);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 10);
  assert.equal(bundle.variants.exodus_route?.default, "all");
  assert.deepEqual(bundle.variants.exodus_route?.options, [
    "exodus_south",
    "exodus_north",
    "exodus_midian",
    "all",
  ]);

  // Default print export ("all") shows all 3 competing routes + shared Journey to Canaan + all 3 Mt. Sinai candidates
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('data-id="route_exodus_south"'));
  assert.ok(colorEn.includes('data-id="route_exodus_north"'));
  assert.ok(colorEn.includes('data-id="route_exodus_midian"'));
  assert.ok(colorEn.includes('data-id="route_exodus_canaan"'));
  assert.ok(colorEn.includes('stroke="#a83318"') && colorEn.includes('stroke-dasharray="6 3"'));
  assert.ok(colorEn.includes('stroke="#1d5c85"') && colorEn.includes('stroke-dasharray="2.5 3"'));
  assert.ok(colorEn.includes('stroke="#2d6a36"') && colorEn.includes('stroke-dasharray="8 3 1.5 3"'));
  assert.ok(colorEn.includes('stroke="#6b4423"') && colorEn.includes('stroke-dasharray="10 3.5"'));
  assert.ok(colorEn.includes("(Jebel Musa)?"));
  assert.ok(colorEn.includes("(Jebel Helal)?"));
  assert.ok(colorEn.includes("(Jabal al-Lawz)?"));

  // Era-specific override: philadelphia -> Rabbah in exodus, Philadelphia in nt-palestine
  assert.ok(colorEn.includes(">Rabbah</text>"));
  assert.ok(!colorEn.includes(">Philadelphia</text>"));
  const ntEn = renderSvg(ntBundle, en, printColor);
  assert.ok(ntEn.includes(">Philadelphia</text>"));

  // Print B&W retains distinct dash patterns + solid exodus_canaan with white casing and appends Region boundary (11 rows = 260)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('stroke-dasharray="7 3.5"'));
  assert.ok(bwEn.includes('stroke-dasharray="2 3"'));
  assert.ok(bwEn.includes('stroke-dasharray="9 3 1.8 3"'));
  assert.ok(bwEn.includes('data-id="route_exodus_canaan-casing"'));
  assert.ok(bwEn.includes(">Region boundary</text>"));

  for (const tr of [en, es, he, ar]) {
    const svg = renderSvg(bundle, tr, printBw, {}, en);
    const lgMatch = svg.match(/<g id="legend"><rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)"/);
    assert.ok(lgMatch, `${tr._meta.lang}: missing legend rect`);
    assert.equal(Number(lgMatch[2]), 260, `${tr._meta.lang}: 11-row exodus B&W legend height should be 260`);
  }

  // Unified variant filtering: selecting exodus_midian isolates Midian route + Jabal al-Lawz (short name) + keeps shared Canaan leg
  const midianOnly = renderSvg(bundle, en, printColor, { variants: { exodus_route: "exodus_midian" } });
  assert.ok(midianOnly.includes('data-id="route_exodus_midian"'));
  assert.ok(midianOnly.includes('data-id="route_exodus_canaan"'));
  assert.ok(!midianOnly.includes('data-id="route_exodus_south"'));
  assert.ok(!midianOnly.includes('data-id="route_exodus_north"'));
  assert.ok(midianOnly.includes('data-id="mount_sinai_jabal_al_lawz"'));
  assert.ok(!midianOnly.includes('data-id="mount_sinai_jebel_musa"'));
  assert.ok(!midianOnly.includes('data-id="mount_sinai_jebel_helal"'));
  assert.ok(!midianOnly.includes("Jabal al-Lawz"));
  assert.ok(
    midianOnly.includes(">Mount Sinai (?)</text>") ||
      (midianOnly.includes(">Mount</tspan>") && midianOnly.includes(">Sinai (?)</tspan>")),
  );
});

test("Phase 2.3: twelve-tribes renders 14 tribal territories, 6 Cities of Refuge, era overrides, inland B&W borders, and conditional legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1000);
  assert.equal(bundle.viewport.height, 1250);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 8);

  const regions = bundle.layers.find((l) => l.id === "regions");
  assert.ok(regions && regions.kind === "polygon" && regions.features.length === 14);
  assert.ok(regions.innerBorders && regions.innerBorders.length > 0, "twelve-tribes must carry inland tribal borders");

  const rivers = bundle.layers.find((l) => l.id === "rivers");
  assert.ok(rivers && rivers.kind === "line");
  assert.ok(rivers.features.some((f) => f.id === "river_kishon"), "twelve-tribes should include river_kishon");

  const refuge = bundle.layers.find((l) => l.id === "cities_of_refuge");
  assert.ok(refuge && refuge.kind === "point" && refuge.role === "refuge");
  assert.deepEqual(
    refuge.features.map((f) => f.id).sort(),
    ["bezer", "golan", "hebron", "kedesh", "ramoth_gilead", "shechem"],
  );

  // Era-specific naming on twelve-tribes vs nt-palestine
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes("Sea of") && colorEn.includes("Chinnereth"));
  assert.ok(colorEn.includes(">Salt</tspan>") && colorEn.includes(">Sea</tspan>"));
  assert.ok(colorEn.includes(">Great Sea</text>"));
  assert.ok(!colorEn.includes("Lake Hula"), "twelve-tribes must omit post-biblical Lake Hula label");
  assert.ok(!colorEn.includes("Yarmuk"), "twelve-tribes must omit post-OT Yarmuk R. label");
  assert.ok(!colorEn.includes(">PHOENICIA</text>"), "twelve-tribes must omit Greek exonym Phoenicia");
  assert.ok(colorEn.includes(">Jebus</tspan>") && colorEn.includes(">(Jerusalem)</tspan>"));
  assert.ok(colorEn.includes(">Dan (Laish)</text>"));
  assert.ok(colorEn.includes(">Beth-shan</text>"));
  assert.ok(colorEn.includes(">Ashdod</text>"));
  assert.ok(colorEn.includes(">Acco</text>"));
  assert.ok(colorEn.includes(">Rabbah</text>"));
  assert.ok(colorEn.includes(">City of Refuge</text>"));
  assert.ok(!colorEn.includes(">Tribal boundary</text>"), "print-color must omit Tribal boundary legend row");
  assert.ok(!colorEn.includes('data-id="region-inner-borders"'), "print-color must not draw dotted borders");

  // Arabic biblical era overrides
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("حبرون"), "Arabic twelve-tribes should use biblical حبرون for Hebron");
  assert.ok(colorAr.includes("يبوس") && colorAr.includes("(أورشليم)"));
  assert.ok(colorAr.includes("بحر") && colorAr.includes("كنارة"));
  assert.ok(colorAr.includes("البحر الكبير"));
  assert.ok(colorAr.includes("بيت شان"));

  // Confirm nt-palestine did NOT regress
  const ntEn = renderSvg(ntBundle, en, printColor);
  assert.ok(ntEn.includes(">Jerusalem</text>"));
  assert.ok(ntEn.includes(">Scythopolis</text>"));
  assert.ok(ntEn.includes(">Azotus</text>"));
  assert.ok(ntEn.includes(">Ptolemais</text>"));
  assert.ok(ntEn.includes(">Philadelphia</text>"));

  // Print B&W draws inland tribal borders and shows 8-row legend (height 196), while print-color shows 7-row legend (height 178)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('data-id="region-inner-borders"'));
  assert.ok(bwEn.includes(">Tribal boundary</text>"));
  assert.ok(!bwEn.includes(">Region boundary</text>"));

  for (const tr of [en, es, he, ar]) {
    const cSvg = renderSvg(bundle, tr, printColor, {}, en);
    const cLg = cSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(cLg, `${tr._meta.lang}: missing color legend rect`);
    assert.equal(Number(cLg[1]), 180, `${tr._meta.lang}: 7-row print-color legend height should be 180`);

    const bSvg = renderSvg(bundle, tr, printBw, {}, en);
    const bLg = bSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(bLg, `${tr._meta.lang}: missing B&W legend rect`);
    assert.equal(Number(bLg[1]), 200, `${tr._meta.lang}: 8-row print-bw legend height should be 200`);
  }

  // Independent layer toggle for cities_of_refuge
  const noRefuge = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "cities_of_refuge").map((l) => l.id));
  const svgNoRefuge = renderSvg(bundle, en, printColor, { visibleLayers: noRefuge });
  assert.ok(!svgNoRefuge.includes('id="layer-cities_of_refuge"'));
  assert.ok(!svgNoRefuge.includes(">Shechem</text>"));
});

test("Phase 2.4: monarchy renders 8 kingdoms, toggleable United Monarchy overlay, 7 Royal Capitals, era overrides, and conditional legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/monarchy.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const tribesBundle = Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1000);
  assert.equal(bundle.viewport.height, 1250);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 9);

  const regions = bundle.layers.find((l) => l.id === "regions");
  assert.ok(regions && regions.kind === "polygon" && regions.features.length === 8);
  assert.ok(regions.innerBorders && regions.innerBorders.length > 0, "monarchy must carry inland kingdom borders");

  const united = bundle.layers.find((l) => l.id === "united_monarchy");
  assert.ok(united && united.kind === "polygon" && united.role === "empire" && united.defaultVisible);
  assert.equal(united.features.length, 1);

  const capitals = bundle.layers.find((l) => l.id === "capitals");
  assert.ok(capitals && capitals.kind === "point" && capitals.role === "capital");
  assert.deepEqual(
    capitals.features.map((f) => f.id).sort(),
    ["bozrah", "damascus", "jerusalem", "kir_hareseth", "philadelphia", "sebaste", "tyre"],
  );

  // Era-specific naming, star markers, and United Monarchy stroke width on print-color
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-united_monarchy"'));
  assert.ok(colorEn.includes('stroke-width="2"'), "united_monarchy must use theme empireColors.strokeWidth=2");
  assert.ok(colorEn.includes('stroke-dasharray="8 4"'));
  assert.ok(colorEn.includes(">Samaria</text>"), "sebaste must resolve as Samaria in monarchy");
  assert.ok(colorEn.includes(">Jerusalem</text>"), "jerusalem must resolve as Jerusalem (not Jebus) in monarchy");
  assert.ok(colorEn.includes(">Rabbah</text>"));
  assert.ok(colorEn.includes(">Beth-shan</text>"));
  assert.ok(colorEn.includes(">Ashdod</text>"));
  assert.ok(colorEn.includes(">Acco</text>"));
  assert.ok(colorEn.includes(">Dan</text>"), "dan must resolve as Dan (not Dan (Laish)) in monarchy");
  assert.ok(colorEn.includes("Sea of") && colorEn.includes("Chinnereth"));
  assert.ok(colorEn.includes(">Salt</tspan>") && colorEn.includes(">Sea</tspan>"));
  assert.ok(colorEn.includes(">Great Sea</text>"));
  assert.ok(!colorEn.includes("Lake Hula"), "monarchy must omit post-biblical Lake Hula label");
  assert.ok(!colorEn.includes("Yarmuk"), "monarchy must omit post-OT Yarmuk R. label");
  assert.ok(!colorEn.includes(">PHOENICIA</text>"), "monarchy must omit Greek exonym Phoenicia");
  assert.ok(colorEn.includes(">Royal capital</text>"));
  assert.ok(colorEn.includes(">United Monarchy (David &amp; Solomon)</text>"));
  assert.ok(!colorEn.includes(">Kingdom boundary</text>"), "print-color must omit Kingdom boundary legend row");
  assert.ok(!colorEn.includes('data-id="region-inner-borders"'));

  // Arabic biblical era overrides
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("السامرة"), "Arabic monarchy must resolve sebaste as السامرة");
  assert.ok(colorAr.includes("أورشليم"), "Arabic monarchy must use biblical أورشليم");
  assert.ok(colorAr.includes("حبرون"), "Arabic monarchy must use biblical حبرون");
  assert.ok(colorAr.includes("بحر") && colorAr.includes("كنارة"));

  // Confirm nt-palestine & twelve-tribes did NOT regress
  const ntEn = renderSvg(ntBundle, en, printColor);
  assert.ok(ntEn.includes(">Sebaste</text>"));
  assert.ok(ntEn.includes(">Philadelphia</text>"));
  const tribesEn = renderSvg(tribesBundle, en, printColor);
  assert.ok(tribesEn.includes(">Jebus</tspan>") && tribesEn.includes(">(Jerusalem)</tspan>"));
  assert.ok(tribesEn.includes(">Dan (Laish)</text>"));

  // Print B&W draws inland kingdom borders and shows 9-row legend (height 214), while print-color shows 8-row legend (height 196)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('data-id="region-inner-borders"'));
  assert.ok(bwEn.includes(">Kingdom boundary</text>"));
  assert.ok(!bwEn.includes(">Region boundary</text>"));

  for (const tr of [en, es, he, ar]) {
    const cSvg = renderSvg(bundle, tr, printColor, {}, en);
    const cLg = cSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(cLg, `${tr._meta.lang}: missing color legend rect`);
    assert.equal(Number(cLg[1]), 200, `${tr._meta.lang}: 8-row print-color legend height should be 200`);

    const bSvg = renderSvg(bundle, tr, printBw, {}, en);
    const bLg = bSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(bLg, `${tr._meta.lang}: missing B&W legend rect`);
    assert.equal(Number(bLg[1]), 220, `${tr._meta.lang}: 9-row print-bw legend height should be 220`);
  }

  // Independent layer toggles: hide united_monarchy OR hide regions
  const noUnited = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "united_monarchy").map((l) => l.id));
  const svgNoUnited = renderSvg(bundle, en, printColor, { visibleLayers: noUnited });
  assert.ok(!svgNoUnited.includes('id="layer-united_monarchy"'));
  assert.ok(svgNoUnited.includes('id="layer-regions"'));

  const noRegions = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "regions").map((l) => l.id));
  const svgNoRegions = renderSvg(bundle, en, printColor, { visibleLayers: noRegions });
  assert.ok(svgNoRegions.includes('id="layer-united_monarchy"'));
  assert.ok(!svgNoRegions.includes('id="layer-regions"'));
});

test("Phase 2.5: ancient-near-east renders 7 borderless cultural regions, continuous Euphrates centerlines, toggleable Abraham migration route, and era overrides across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/ancient-near-east.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const tribesBundle = Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json"));
  const monarchyBundle = Bundle.parse(loadJson("dist/bundles/monarchy.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1250);
  assert.equal(bundle.viewport.height, 800);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 7);

  // 7 soft borderless cultural regions (noInnerBorders: true)
  const regions = bundle.layers.find((l) => l.id === "regions");
  assert.ok(regions && regions.kind === "polygon" && regions.features.length === 7);
  assert.equal(regions.innerBorders, undefined, "ancient-near-east cultural regions must omit inner borders");

  // Restored continuous Euphrates/Murat reservoir centerlines present in rivers layer
  const rivers = bundle.layers.find((l) => l.id === "rivers");
  assert.ok(rivers && rivers.kind === "line");
  const riverIds = new Set(rivers.features.map((f) => f.id));
  assert.ok(riverIds.has("river_firat_centerline"), "Upper Euphrates dam centerlines must be included");
  assert.ok(riverIds.has("river_al_furat_centerline"), "Lake Assad dam centerline must be included");
  assert.ok(riverIds.has("river_tigris") && riverIds.has("river_euphrates") && riverIds.has("river_nile"));

  // Abraham's 3-leg migration route
  const route = bundle.layers.find((l) => l.id === "patriarchs_route");
  assert.ok(route && route.kind === "line" && route.role === "route" && route.defaultVisible);
  assert.deepEqual(
    route.features.map((f) => f.id).sort(),
    ["abraham_canaan_egypt", "abraham_haran_canaan", "abraham_ur_haran"],
  );

  // Era-specific naming, dashed route styling, and uncertain sites on print-color
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-patriarchs_route"'));
  assert.ok(colorEn.includes('stroke="#a83318"') && colorEn.includes('stroke-dasharray="7 3.5"'));
  assert.ok(colorEn.includes(">Salem (Jerusalem)</text>"), "jerusalem must resolve as Salem (Jerusalem)");
  assert.ok(colorEn.includes(">Laish (Dan)</text>"), "dan must resolve as Laish (Dan) on ancient-near-east");
  assert.ok(colorEn.includes(">Salt Sea</text>"), "dead_sea must resolve as Salt Sea");
  assert.ok(colorEn.includes(">Great Sea</text>"), "mediterranean_sea must resolve as Great Sea");
  assert.ok(colorEn.includes(">Lower Sea</text>") || colorEn.includes(">Lower</tspan>"), "persian_gulf must resolve as Lower Sea on ancient-near-east");
  assert.ok(!colorEn.includes("Lake Van") && !colorEn.includes("Lake Urmia"), "modern lake names must be excluded on ancient-near-east");
  assert.ok(!colorEn.includes("Syrian Desert") && !colorEn.includes("SYRIAN DESERT") && !colorEn.includes("CYPRUS"), "Syrian Desert and Cyprus must be excluded on ancient-near-east");
  assert.ok(colorEn.includes(">Mount Ararat (?)</text>"));
  assert.ok(colorEn.includes(">Sodom (?)</text>"));
  assert.ok(colorEn.includes('data-id="sodom"><circle '), "sodom should render as a hollow circle");
  assert.ok(colorEn.includes('data-id="eridu"><circle '), "eridu should render as a town circle");
  // Legend uncertain row should show both hollow circle (Sodom) and hollow mountain triangle (Mount Ararat)
  const legendStart = colorEn.indexOf('<g id="legend">');
  const legendSvg = colorEn.slice(legendStart, colorEn.indexOf("</g>", legendStart));
  const hollowAttrs = `fill="${printColor.marker.hollowFill}" stroke="${printColor.marker.hollowStroke}"`;
  assert.ok(legendSvg.includes(hollowAttrs) && legendSvg.includes("<circle ") && legendSvg.includes("<path d=\"M"), "ancient-near-east legend must display both hollow circle and hollow triangle for uncertain symbols");
  assert.ok(colorEn.includes(">Hattusa</text>") && colorEn.includes(">Ur</text>") && colorEn.includes(">Haran</text>"));
  assert.ok(colorEn.includes(">Abraham&#39;s migration (Gen 11–12)</text>") || colorEn.includes(">Abraham's migration (Gen 11–12)</text>"));

  // Arabic biblical era overrides and RTL uncertainty mark
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("سالم (أورشليم)"), "Arabic ANE must resolve jerusalem as سالم (أورشليم)");
  assert.ok(colorAr.includes("لايش (دان)"), "Arabic ANE must resolve dan as لايش (دان)");
  assert.ok(colorAr.includes("حبرون"), "Arabic ANE must use biblical حبرون");
  assert.ok(colorAr.includes("بحر الملح") && colorAr.includes("البحر الكبير"));
  assert.ok(colorAr.includes("البحر السفلي") || (colorAr.includes("البحر") && colorAr.includes("السفلي")), "Arabic ANE must resolve persian_gulf as البحر السفلي");
  assert.ok(colorAr.includes("سدوم (؟)") && colorAr.includes("جبل أراراط (؟)"));

  // Confirm earlier maps did NOT regress and ot-empires keeps Persian Gulf
  assert.ok(renderSvg(ntBundle, en, printColor).includes(">Jerusalem</text>"));
  assert.ok(renderSvg(tribesBundle, en, printColor).includes(">Jebus</tspan>"));
  assert.ok(renderSvg(monarchyBundle, en, printColor).includes(">Jerusalem</text>"));
  const otBundle = Bundle.parse(loadJson("dist/bundles/ot-empires.bundle.json"));
  const otEn = renderSvg(otBundle, en, printColor);
  assert.ok(otEn.includes("Persian Gulf") || (otEn.includes("Persian") && otEn.includes("Gulf")), "ot-empires must still render Persian Gulf");

  // Because noInnerBorders=true, both print-color and print-bw render an identical 7-row legend (height 178)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(!bwEn.includes('data-id="region-inner-borders"'));
  assert.ok(bwEn.includes('stroke="#000000"') && bwEn.includes('stroke-dasharray="7 3.5"'));

  for (const tr of [en, es, he, ar]) {
    for (const th of [printColor, printBw]) {
      const svg = renderSvg(bundle, tr, th, {}, en);
      const lg = svg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
      assert.ok(lg, `${tr._meta.lang}/${th.id}: missing legend rect`);
      assert.equal(Number(lg[1]), 180, `${tr._meta.lang}/${th.id}: 7-row legend height should be 180`);
    }
  }

  // Independent layer toggles: hide patriarchs_route OR hide regions
  const noRoute = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "patriarchs_route").map((l) => l.id));
  const svgNoRoute = renderSvg(bundle, en, printColor, { visibleLayers: noRoute });
  assert.ok(!svgNoRoute.includes('id="layer-patriarchs_route"'));
  assert.ok(svgNoRoute.includes('id="layer-regions"'));

  const noRegions = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "regions").map((l) => l.id));
  const svgNoRegions = renderSvg(bundle, en, printColor, { visibleLayers: noRegions });
  assert.ok(svgNoRegions.includes('id="layer-patriarchs_route"'));
  assert.ok(!svgNoRegions.includes('id="layer-regions"'));
});

test("Phase 2.6: ot-empires renders 3 toggleable nested empires, 7 capital stars, exile/return routes, and era overrides across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/ot-empires.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const aneBundle = Bundle.parse(loadJson("dist/bundles/ancient-near-east.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1250);
  assert.equal(bundle.viewport.height, 780);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 9);

  // 3 nested empire polygon layers stacked back-to-front (Persia -> Assyria -> Babylon)
  const layerIds = bundle.layers.map((l) => l.id);
  const iPersia = layerIds.indexOf("empire_persia");
  const iAssyria = layerIds.indexOf("empire_assyria");
  const iBabylon = layerIds.indexOf("empire_babylon");
  assert.ok(iPersia >= 0 && iAssyria > iPersia && iBabylon > iAssyria, "empires must stack Persia -> Assyria -> Babylon");
  for (const id of ["empire_persia", "empire_assyria", "empire_babylon"]) {
    const l = bundle.layers.find((x) => x.id === id);
    assert.ok(l && l.kind === "polygon" && l.role === "empire" && l.defaultVisible && l.features.length >= 1);
  }

  // 2 exile routes default ON + return_exiles default OFF
  const exAssyria = bundle.layers.find((l) => l.id === "exile_assyria");
  const exBabylon = bundle.layers.find((l) => l.id === "exile_babylon");
  const retExiles = bundle.layers.find((l) => l.id === "return_exiles");
  assert.ok(exAssyria && exAssyria.kind === "line" && exAssyria.role === "route" && exAssyria.defaultVisible);
  assert.ok(exBabylon && exBabylon.kind === "line" && exBabylon.role === "route" && exBabylon.defaultVisible);
  assert.ok(retExiles && retExiles.kind === "line" && retExiles.role === "route" && !retExiles.defaultVisible);

  // 7 Imperial & Biblical capitals (5-pointed stars)
  const capitals = bundle.layers.find((l) => l.id === "capitals");
  assert.ok(capitals && capitals.kind === "point" && capitals.role === "capital");
  assert.deepEqual(
    capitals.features.map((f) => f.id).sort(),
    ["babylon", "ecbatana", "jerusalem", "nineveh", "persepolis", "sebaste", "susa"],
  );

  // Default print-color render: 3 empires + 2 exile routes, return_exiles hidden, era overrides active
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-empire_persia"'));
  assert.ok(colorEn.includes('id="layer-empire_assyria"'));
  assert.ok(colorEn.includes('id="layer-empire_babylon"'));
  assert.ok(colorEn.includes('id="layer-exile_assyria"') && colorEn.includes('stroke="#9e2a1c"') && colorEn.includes('stroke-dasharray="6 3"'));
  assert.ok(colorEn.includes('id="layer-exile_babylon"') && colorEn.includes('stroke="#68337a"') && colorEn.includes('stroke-dasharray="9 3 1.5 3"'));
  assert.ok(!colorEn.includes('id="layer-return_exiles"'), "return_exiles must default OFF");
  assert.ok(colorEn.includes(">Samaria</text>"), "sebaste must resolve as Samaria in ot-empires");
  assert.ok(colorEn.includes(">Great Sea</text>"), "mediterranean_sea must resolve as Great Sea");
  assert.ok(colorEn.includes(">Persepolis</text>") && colorEn.includes(">Ecbatana</text>") && colorEn.includes(">Thebes</text>"));

  // Arabic & Hebrew biblical era overrides (thebes_egypt wraps onto two <tspan> lines via byLang)
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("أورشليم") && colorAr.includes("السامرة") && colorAr.includes("البحر الكبير"));
  assert.ok(colorAr.includes("أحمثا (إكباتانا)") && colorAr.includes("نو آمون") && colorAr.includes("(طيبة)") && colorAr.includes("برسبوليس"));
  const colorHe = renderSvg(bundle, he, printColor, {}, en);
  assert.ok(colorHe.includes("שומרון") && colorHe.includes("אחמתא") && colorHe.includes("נא אמון") && colorHe.includes("(תבאי)"));

  // Confirm earlier maps did NOT regress
  assert.ok(renderSvg(ntBundle, en, printColor).includes(">Sebaste</text>"));
  assert.ok(renderSvg(aneBundle, en, printColor).includes(">Salem (Jerusalem)</text>"));

  // 9-row legend height (214) across all 4 languages and both print themes
  for (const tr of [en, es, he, ar]) {
    for (const th of [printColor, printBw]) {
      const svg = renderSvg(bundle, tr, th, {}, en);
      const lg = svg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
      assert.ok(lg, `${tr._meta.lang}/${th.id}: missing legend rect`);
      assert.equal(Number(lg[1]), 220, `${tr._meta.lang}/${th.id}: 9-row legend height should be 220`);
    }
  }

  // Independent toggles: Persia-only + return_exiles ON
  const persiaReturn = new Set(
    bundle.layers
      .filter((l) => l.defaultVisible && !["empire_assyria", "empire_babylon", "exile_assyria", "exile_babylon"].includes(l.id))
      .map((l) => l.id),
  );
  persiaReturn.add("return_exiles");
  const svgReturn = renderSvg(bundle, en, printColor, { visibleLayers: persiaReturn });
  assert.ok(svgReturn.includes('id="layer-empire_persia"'));
  assert.ok(!svgReturn.includes('id="layer-empire_assyria"'));
  assert.ok(!svgReturn.includes('id="layer-empire_babylon"'));
  assert.ok(svgReturn.includes('id="layer-return_exiles"') && svgReturn.includes('stroke="#1b6b58"') && svgReturn.includes('stroke-dasharray="3 3.5"'));
});

test("legend uncertain item dynamically reflects every hollow symbol present on each map", () => {
  const en = I18n.parse(loadJson("i18n/en.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const light = Theme.parse(loadJson("themes/app-light.json"));
  const hollowStyle = `fill="${light.marker.hollowFill}" stroke="${light.marker.hollowStroke}"`;

  const extractUncertainRow = (svg: string): string => {
    const lgStart = svg.indexOf('<g id="legend">');
    const lg = svg.slice(lgStart, svg.indexOf("</g>", lgStart));
    const idx = lg.indexOf("Uncertain or traditional location");
    const arIdx = lg.indexOf("موقع غير مؤكد أو تقليدي");
    const labelPos = idx >= 0 ? idx : arIdx;
    assert.ok(labelPos > 0, "missing uncertain legend label");
    // Grab the slice between the previous legend label </text> and this label
    const prevEnd = lg.lastIndexOf("</text>", labelPos);
    const prevPrevEnd = lg.lastIndexOf("</text>", prevEnd - 1);
    return lg.slice(prevPrevEnd, labelPos);
  };

  // nt-palestine: only hollow circle
  const ntRow = extractUncertainRow(renderSvg(Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json")), en, light));
  assert.equal((ntRow.match(new RegExp(`<circle [^>]*${hollowStyle}`, "g")) ?? []).length, 1);
  assert.equal((ntRow.match(new RegExp(`<path [^>]*${hollowStyle}`, "g")) ?? []).length, 0);

  // ancient-near-east: hollow circle (Sodom) + hollow triangle (Mount Ararat)
  const aneRow = extractUncertainRow(renderSvg(Bundle.parse(loadJson("dist/bundles/ancient-near-east.bundle.json")), en, light));
  assert.equal((aneRow.match(new RegExp(`<circle [^>]*${hollowStyle}`, "g")) ?? []).length, 1);
  assert.equal((aneRow.match(new RegExp(`<path [^>]*${hollowStyle}`, "g")) ?? []).length, 1);

  // exodus: hollow diamond (sites) + hollow triangle (mountains), no hollow circle
  const exRow = extractUncertainRow(renderSvg(Bundle.parse(loadJson("dist/bundles/exodus.bundle.json")), en, light));
  assert.equal((exRow.match(new RegExp(`<circle [^>]*${hollowStyle}`, "g")) ?? []).length, 0);
  assert.equal((exRow.match(new RegExp(`<path [^>]*${hollowStyle}`, "g")) ?? []).length, 2);

  // monarchy: hollow circle (Ziklag) + hollow diamond (Tishbe, Gilgal)
  const monRow = extractUncertainRow(renderSvg(Bundle.parse(loadJson("dist/bundles/monarchy.bundle.json")), en, light));
  assert.equal((monRow.match(new RegExp(`<circle [^>]*${hollowStyle}`, "g")) ?? []).length, 1);
  assert.equal((monRow.match(new RegExp(`<path [^>]*${hollowStyle}`, "g")) ?? []).length, 1);

  // twelve-tribes: hollow diamond (Ai, Gilgal) + hollow bullseye refuge (Golan, Bezer -> 2 circles)
  const triRow = extractUncertainRow(renderSvg(Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json")), en, light));
  assert.equal((triRow.match(new RegExp(`<circle [^>]*${hollowStyle}`, "g")) ?? []).length, 2);
  assert.equal((triRow.match(new RegExp(`<path [^>]*${hollowStyle}`, "g")) ?? []).length, 1);

  // Arabic RTL ancient-near-east also emits both hollow shapes + Arabic ؟
  const aneArRow = extractUncertainRow(renderSvg(Bundle.parse(loadJson("dist/bundles/ancient-near-east.bundle.json")), ar, light, {}, en));
  assert.equal((aneArRow.match(new RegExp(`<circle [^>]*${hollowStyle}`, "g")) ?? []).length, 1);
  assert.equal((aneArRow.match(new RegExp(`<path [^>]*${hollowStyle}`, "g")) ?? []).length, 1);
  assert.ok(aneArRow.includes(">؟</text>"));
});
