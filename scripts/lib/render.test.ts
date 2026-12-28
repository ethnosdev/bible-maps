import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { qMark, renderSvg, routeArrows, splitTwoLines, svgAnchor, uncertainTag } from "./render.js";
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
  assert.equal(routeArrows("M0,0 L120,0", "forward", "#000", 2).length, 2);
  assert.equal(routeArrows("M0,0 L40,0", "backward", "#000", 2).length, 1);
  assert.equal(routeArrows("M0,0 L40,0", "both", "#000", 2).length, 2);
  assert.equal(routeArrows("M0,0 L10,0", "forward", "#000", 2).length, 0);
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
