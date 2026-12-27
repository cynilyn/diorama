import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

const { D_ASPHALT, D_CLAY, D_PAVEMENT, D_SPREAD, dGranite, dPaint, dPavers } =
  await import("#engine/d-street.js");
const { asphalt, pavementTone } = await import("#engine/road-paint.js");
const { pavementHelpers, pavementShader } = await import("#engine/sidewalk-finish.js");

const light = (hex) => {
  const { r, g, b } = new T.Color(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test("the shared road tones are those of design D", () => {
  assert.equal(asphalt, D_ASPHALT);
  assert.equal(pavementTone, D_PAVEMENT);
  const kinds = ["service", "minor", "tertiary", "secondary", "primary", "trunk", "motorway"];
  assert.deepEqual(Object.keys(asphalt), kinds);
});

test("asphalt is a cool grey, darker on wider roads and below pavement and paint", () => {
  const tones = Object.values(D_ASPHALT);
  tones.forEach((hex, i) => {
    const { r, g, b } = new T.Color(hex);
    assert.ok(r <= g && g <= b && b - r < 0.05, `${hex} is not a calm cool grey`);
    if (i) assert.ok(light(hex) < light(tones[i - 1]), `${hex} is out of order`);
    assert.ok(light(hex) < light(D_PAVEMENT) * 0.8, `${hex} is as pale as the pavement`);
    assert.ok(light("#f5f3ea") > light(hex) * 1.7, `white lines fade on ${hex}`);
  });
});

test("the pavers of the reference stay in gamut and keep their mean", () => {
  const { r, g, b } = new T.Color(D_PAVEMENT);
  [r, g, b].forEach((mean, i) => assert.ok(mean * (1 + D_SPREAD[i] + 0.025) <= 1));
  const reference = [[225, 215, 196], [217, 207, 188], [229, 219, 201], [213, 203, 183]];
  const mean = new T.Color(D_PAVEMENT).getHex();
  [16, 8, 0].forEach((shift, i) => {
    const average = reference.reduce((sum, tone) => sum + tone[i], 0) / 4;
    assert.ok(Math.abs(((mean >> shift) & 255) - average) <= 1);
  });
  assert.ok(D_CLAY > 0 && D_CLAY <= 0.05);
});

test("the shader uses every part, at one hash more than before for paint only", () => {
  for (const part of [dPavers, dGranite, dPaint]) assert.ok(pavementShader.includes(part));
  const all = pavementHelpers + pavementShader;
  assert.doesNotMatch(all, /texture|sampler|uniform|clock|\b(for|while)\s*\(/);
  assert.doesNotMatch(dPavers + dGranite, /slabHash/);
  assert.equal(dPaint.split("slabHash").length, 2);
  // Paint gives up at 2.4 cm per pixel, so the view of the map does not pay for it.
  assert.match(dPaint, /vSpan\.w<\.5&&grain<\.024/);
  // Pavers and kerbs return to the plain tones of the map before the branch ends.
  for (const part of [dPavers, dGranite]) assert.match(part, /diffuseColor\.rgb\*=mix\(vec3\(1\.\),.*,close\);$/);
});
