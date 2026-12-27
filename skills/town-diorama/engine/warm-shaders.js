// The first frame of the regional map needs about a dozen shaders. Drawing waits for each of
// them in turn, while a browser that is asked for all of them at once compiles side by side.

/**
 * Ask for the shaders of all that `scene` shows. Hidden parts, like those of the games, get
 * theirs when they appear. Returns how many kinds of objects it asked for.
 */
export function warmShaders(renderer, scene, camera) {
  const kinds = new Map();
  scene.traverseVisible((object) => {
    for (const material of [object.material ?? []].flat()) {
      if (!material.visible) continue;
      // The same material has another shader on instances, and again with colours of their own.
      const kind = [material.uuid, Boolean(object.isInstancedMesh), Boolean(object.instanceColor)].join();
      if (!kinds.has(kind)) kinds.set(kind, object);
    }
  });
  for (const object of new Set(kinds.values())) {
    // Its children are visited on their own, if they are visible.
    const { children } = object;
    object.children = [];
    try {
      renderer.compile(object, camera, scene);
    } finally {
      object.children = children;
    }
  }
  return kinds.size;
}
