// Rules for the source of the shopfront shader.
import test from "node:test";
import assert from "node:assert/strict";
import { facadeShader } from "#engine/region-facades.js";

const shader = facadeShader.replace(/\/\/.*/g, "").replace(/\s+/g, "");
const from = shader.indexOf("if(shop>.5&&role<1.5&&"),
  to = shader.lastIndexOf("diffuseColor.rgb=paint;");
const storefront = shader.slice(from, to);

test("shopfronts are one block, only for the street level of shops", () => {
  assert(from > 0 && to > from);
  assert(storefront.startsWith("if(shop>.5&&role<1.5&&bayMetres.y<street+bayWidth.y){"));
  assert(storefront.endsWith("}"));
  // Whatever it paints or lights ends at the top of that level.
  assert.match(storefront, /paint=mix\(paint,face,area\);/);
  assert.match(storefront, /windowLight=mix\(windowLight,glow,area\);/);
});

test("shopfronts stay cheap: no textures, loops, animation or derivatives", () => {
  assert.doesNotMatch(storefront, /texture|clock|\b(for|while)\(|dFd[xy]|fwidth|discard/);
  assert.match(storefront, /if\(fine>0\.\)\{/, "Distant walls skip the joinery");
});

test("shop light depends on the hour and the shutter", () => {
  assert.match(storefront, /trading=1\.-shut;/);
  assert.match(storefront, /vec3glow=[^;]*\*trading\*darkness;/);
});
