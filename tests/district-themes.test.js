import test from "node:test";
import assert from "node:assert/strict";
import { districtThemes } from "#engine/district-themes.js";

const IDS = ["station", "lake", "central", "roadside", "nightmarket", "campus", "market", "local"];

test("every theme keeps the shared contract", () => {
  assert.deepEqual(Object.keys(districtThemes).sort(), [...IDS].sort());
  for (const [id, theme] of Object.entries(districtThemes)) {
    assert.deepEqual(Object.keys(theme).sort(), ["accent", "id", "shops", "trim"]);
    assert.equal(theme.id, id);
    for (const tone of [theme.accent, theme.trim])
      assert(Number.isInteger(tone) && tone >= 0 && tone <= 0xffffff, `${id}: ${tone}`);
    assert(theme.shops.length > 0);
    assert.equal(new Set(theme.shops).size, theme.shops.length, `${id} repeats a shop`);
    for (const shop of theme.shops)
      assert(Number.isInteger(shop) && shop >= 0 && shop <= 9, `${id}: shop ${shop}`);
  }
});
