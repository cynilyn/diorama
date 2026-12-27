// Roads, pavements and paint must stay apart in value.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { D_ASPHALT, D_PAVEMENT, D_SPREAD, D_STONE, dPavers } from "#engine/d-street.js";

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const linear = (hex) => new T.Color(hex).toArray();
const light = (hex) => luma(linear(hex));
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** A tone that a module keeps to itself. */
function tone(file, name) {
  const source = readFileSync(new URL(`../skills/town-diorama/engine/${file}`, import.meta.url), "utf8");
  return source.match(new RegExp(`\\b${name} = color\\("(#\\w{6})"\\)`))[1];
}
const stone = linear(D_PAVEMENT).map((n, i) => n * D_STONE[i]);

test("asphalt is neutral and well below the pavement", () => {
  for (const [kind, hex] of Object.entries(D_ASPHALT)) {
    const [r, , b] = linear(hex);
    assert.ok(Math.abs(r - b) < 0.05, `${kind} is tinted`);
    assert.ok(contrast(light(D_PAVEMENT), light(hex)) > 2.3, `${kind} is too pale`);
  }
});

test("lane paint is clear on every road with lanes", () => {
  const white = light(tone("road-paint.js", "WHITE")),
    yellow = light(tone("road-paint.js", "YELLOW"));
  for (const kind of ["tertiary", "secondary", "primary", "trunk", "motorway"]) {
    assert.ok(contrast(white, light(D_ASPHALT[kind])) > 4.5, `white on ${kind}`);
    assert.ok(contrast(yellow, light(D_ASPHALT[kind])) > 2.5, `yellow on ${kind}`);
  }
});

test("pavers are pale warm stone close up, and stay in gamut", () => {
  const [r, g, b] = stone;
  assert.ok(r > g && g > b, "not warm");
  assert.ok(r - b < 0.2, "still sandy");
  stone.forEach((n, i) => assert.ok(n * (1 + D_SPREAD[i] + 0.025) <= 1));
  assert.ok(dPavers.includes(D_STONE.map((n) => n.toFixed(3)).join()));
});

test("the granite aprons at crossings stand out from the pavers", () => {
  assert.ok(contrast(luma(stone), light(tone("crossing-corners.js", "GRANITE"))) > 1.4);
});
