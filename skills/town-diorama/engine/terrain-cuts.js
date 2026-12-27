// Cuts openings out of the triangles of the terrain, where a road goes below it.
// Pure numbers, without a scene.

/** Metres from the carriageway in a cutting to the outside of the wall beside it. */
export const PIT_EDGE = 1.25;

/** Whether two convex outlines, as lists of [x, z], overlap. */
export function overlap(p, q) {
  return [p, q].every((shape) =>
    shape.every(([ax, az], i) => {
      const [bx, bz] = shape[(i + 1) % shape.length];
      const [a, b] = [p, q].map((o) => o.map(([x, z]) => (bx - ax) * (z - az) - (bz - az) * (x - ax)));
      return Math.min(...a) < Math.max(...b) && Math.min(...b) < Math.max(...a);
    }),
  );
}

/** Cut a convex outline of vertices where f is 0: [below, above]. All their numbers go along. */
function split(outline, f) {
  const below = [],
    above = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length],
      u = f(p),
      v = f(q);
    if (u <= 0) below.push(p);
    if (u >= 0) above.push(p);
    if (u * v >= 0) return;
    const t = u / (u - v),
      cut = p.map((n, k) => n + (q[k] - n) * t);
    below.push(cut);
    above.push(cut);
  });
  return [below, above].map((part) => (part.length > 2 && areaOf(part) > 1e-9 ? part : null));
}
const areaOf = (p) =>
  Math.abs(p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length];
    return sum + a[0] * b[2] - b[0] * a[2];
  }, 0)) / 2;

/**
 * The mesh of a rectangle [x, z, width, depth] of the land without its `openings`, which are
 * outlines of [x, z] anywhere on the map. `heights` holds rows of `cols` points, `spacing` apart.
 */
export function terrainPiece({ heights, cols, spacing, ground, bounds: [X0, X1, Z0, Z1] }, [x, z, width, depth], openings) {
  const nx = Math.round(width / spacing),
    nz = Math.round(depth / spacing),
    i0 = Math.round((x - X0) / spacing),
    j0 = Math.round((z - Z0) / spacing);
  const mesh = { position: [], normal: [], uv: [], index: [] };
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = x + i * spacing,
        v = z + j * spacing,
        n = [ground(u - spacing, v) - ground(u + spacing, v), 2 * spacing, ground(u, v - spacing) - ground(u, v + spacing)],
        l = Math.hypot(...n);
      mesh.position.push(u, heights[(j0 + j) * cols + i0 + i], v);
      mesh.normal.push(...n.map((k) => k / l));
      mesh.uv.push((u - X0) / (X1 - X0), 1 - (v - Z0) / (Z1 - Z0));
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i,
          b = a + nx + 1;
        mesh.index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  const here = openings.filter((hole) =>
    hole.some(([u]) => u > x) && hole.some(([u]) => u < x + width) && hole.some(([, v]) => v > z) && hole.some(([, v]) => v < z + depth));
  return { ...mesh, index: cutTerrain(mesh, here) };
}

/**
 * Take the convex `holes`, outlines of [x, z], out of a mesh. `position`, `normal` and `uv` are
 * the lists of its attributes, which grow by the vertices along the cuts, and `index` those of its
 * triangles. Returns the new index.
 */
export function cutTerrain({ position, normal, uv, index }, holes) {
  if (!holes.length) return index;
  const left = [];
  const boxes = holes.map((hole) => {
    const [xs, zs] = [0, 1].map((k) => hole.map((q) => q[k]));
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  });
  const vertex = (i) => [
    ...position.slice(3 * i, 3 * i + 3), ...normal.slice(3 * i, 3 * i + 3), ...uv.slice(2 * i, 2 * i + 2),
  ];
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]],
      xs = corners.map((k) => position[3 * k]),
      zs = corners.map((k) => position[3 * k + 2]);
    const flat = xs.map((x, k) => [x, zs[k]]),
      hit = holes.filter((hole, n) => {
        const [x0, x1, z0, z1] = boxes[n];
        return Math.min(...xs) < x1 && Math.max(...xs) > x0 && Math.min(...zs) < z1 && Math.max(...zs) > z0 && overlap(flat, hole);
      });
    if (!hit.length) {
      left.push(...corners);
      continue;
    }
    let parts = [corners.map(vertex)];
    for (const hole of hit) {
      const turn = Math.sign(hole.reduce((sum, a, k) => {
        const b = hole[(k + 1) % hole.length];
        return sum + a[0] * b[1] - b[0] * a[1];
      }, 0));
      parts = parts.flatMap((part) => {
        if (!overlap(part.map(([x, , z]) => [x, z]), hole)) return [part];
        const kept = [];
        let rest = part;
        hole.forEach(([ax, az], k) => {
          if (!rest) return;
          const [bx, bz] = hole[(k + 1) % hole.length];
          const [outside, inside] = split(rest, ([x, , z]) => turn * ((bx - ax) * (z - az) - (bz - az) * (x - ax)));
          if (outside) kept.push(outside);
          rest = inside;
        });
        return kept;
      });
    }
    for (const part of parts) {
      const first = position.length / 3;
      for (const v of part) {
        position.push(...v.slice(0, 3));
        normal.push(...v.slice(3, 6));
        uv.push(...v.slice(6));
      }
      for (let k = 2; k < part.length; k++) left.push(first, first + k - 1, first + k);
    }
  }
  return left;
}
