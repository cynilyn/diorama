import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { warmShaders } from "#engine/warm-shaders.js";

test("every visible kind of object is asked for once, and nothing hidden", () => {
  const scene = new T.Scene(),
    geometry = new T.BoxGeometry(),
    [stone, leaf, game] = [0, 1, 2].map(() => new T.MeshLambertMaterial());
  const add = (object, parent = scene) => (parent.add(object), object);
  const house = add(new T.Mesh(geometry, stone));
  add(new T.Mesh(geometry, stone));
  const inside = add(new T.Mesh(geometry, game), house);
  inside.visible = false;
  add(new T.InstancedMesh(geometry, stone, 2));
  const trees = add(new T.InstancedMesh(geometry, leaf, 2));
  trees.setColorAt(0, new T.Color());
  add(new T.InstancedMesh(geometry, leaf, 2));
  const away = add(new T.Group());
  away.visible = false;
  add(new T.Mesh(geometry, game), away);
  add(new T.Mesh(geometry, [leaf, stone]));

  const asked = [];
  const count = warmShaders({
    compile(object, camera, target) {
      assert.equal(target, scene, "with the lights of the scene");
      object.traverse((o) => asked.push(o));
    },
  }, scene, new T.OrthographicCamera());
  // Stone, stone on instances, leaves on instances with and without colours, and plain leaves.
  assert.equal(count, 5);
  assert.equal(asked.length, 5);
  assert.ok(asked.includes(house) && !asked.includes(inside));
  assert.deepEqual(house.children, [inside]);
});
