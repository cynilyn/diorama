import { plazas, subways, walks } from "#town/places.js";

// Pavement around the station entrances and lifts, painted into the close-up ground of
// region.js: no mesh, no texture and nothing per frame. Roads are painted over it.

const m = (metres) => metres / 150; // in map units
const APRON = m(2.2), // paving around what stands on it
  LINK = m(5), // width of the way from a lift to its nearest entrance
  OVERLAP = m(1.5), // how far that way reaches into the apron of the entrance
  SLAB = m(3); // a texel is about 1.2 m, so finer slabs would only blur
// Pale warm granite in two tones, with a dark border toward the pavement.
const [PALE, DARK, RIM] = ["#d8cebc", "#b6ab98", "#77756f"];
// Shade at the foot of the walls, like that of the buildings: colour and width.
const CONTACT = [["#20262d2e", m(3.2)], ["#20262d5c", m(1.5)]];

/** From the map to the axes of a yaw, as regional-models.js turns its parts, and back. */
function axes(yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return {
    local: ([x, z]) => [x * c - z * s, x * s + z * c],
    map: ([u, v]) => [u * c + v * s, v * c - u * s],
  };
}
/** Always the same way round, so that overlapping outlines fill as one shape. */
const rectangle = ({ map }, [u0, u1, v0, v1]) =>
  [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(map);
function extent(points, margin = 0) {
  return [0, 1].flatMap((k) => {
    const list = points.map((p) => p[k]);
    return [Math.min(...list) - margin, Math.max(...list) + margin];
  });
}

/** The pad below each entrance and lift, from the solid boxes that stand on the ground. */
function padsOf(site) {
  const places = [];
  function at(x, z) {
    const place = { x, z, yaw: 0, footings: [] };
    places.push(place);
    const box = (dx, y, dz, w, h, d, color, yaw = 0, detail = false) => {
      if (detail || y - h / 2 > 1) return;
      place.yaw = yaw;
      const base = rectangle(axes(yaw), [-m(w) / 2, m(w) / 2, -m(d) / 2, m(d) / 2]);
      place.footings.push(base.map(([p, q]) => [x + m(dx) + p, z + m(dz) + q]));
    };
    return { at, box, cylinder() {}, sign() {} };
  }
  site.draw(at(site.x, site.z));
  return places.filter((p) => p.footings.length).map((place) => {
    const frame = axes(place.yaw),
      area = extent(place.footings.flat().map(frame.local), APRON);
    return { ...place, frame, area, outline: rectangle(frame, area) };
  });
}
/** The way from the middle of a lift's pad to the nearest part of an entrance's. */
function wayTo({ outline }, { frame, area: [u0, u1, v0, v1] }) {
  const from = [0, 1].map((k) => (outline[0][k] + outline[2][k]) / 2),
    [u, v] = frame.local(from);
  const to = frame.map([
    Math.max(u0 + OVERLAP, Math.min(u1 - OVERLAP, u)),
    Math.max(v0 + OVERLAP, Math.min(v1 - OVERLAP, v)),
  ]);
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const way = axes(Math.atan2(dx, dz)),
    length = Math.hypot(dx, dz),
    [a, b] = way.local(from);
  return { length, outline: rectangle(way, [a - LINK / 2, a + LINK / 2, b, b + length]) };
}

/** One apron for each entrance, together with the lifts nearest to it. */
export const stationAprons = subways.flatMap(({ model: site, exits }) => {
  const isExit = (pad) => exits.some(([, x, z]) => x === pad.x && z === pad.z);
  const pads = padsOf(site);
  const aprons = pads.filter(isExit).map((pad) => ({ pads: [pad], outlines: [pad.outline] }));
  for (const lift of pads.filter((pad) => !isExit(pad))) {
    const ways = aprons.map((apron) => ({ apron, ...wayTo(lift, apron.pads[0]) }));
    const { apron, outline } = ways.sort((a, b) => a.length - b.length)[0];
    apron.pads.push(lift);
    apron.outlines.push(lift.outline, outline);
  }
  return aprons.map((apron) => ({ ...apron, box: extent(apron.outlines.flat(), m(1)) }));
});

const JOINT = "#c3b7a2", // strips along a plaza, between its slabs
  TACTILE = "#d9ab3a",
  WALK = "#e3dac8"; // of a garden path, as region.js paints them
/**
 * Paint the plazas and garden paths of the landmarks. Strips of darker stone run along a
 * plaza and cross it every 28 m, with a yellow line for the blind down the middle.
 */
export function paintPlazas(ctx, [x, z, w, d], detailed) {
  const meets = ([a, b, c, e]) => a < x + w && b > x && c < z + d && e > z;
  const line = (points, color, width) => {
    ctx.beginPath();
    points.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (const points of walks) if (detailed && meets(extent(points, m(3)))) line(points, WALK, m(2.6));
  for (const { box, axis, solids } of plazas) {
    if (!meets(box)) continue;
    const [x0, x1, z0, z1] = box;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, z0, x1 - x0, z1 - z0);
    ctx.clip();
    ctx.fillStyle = PALE;
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
    if (detailed) {
      for (let k = 1; axis + m(5.5 * k) < x1; k++)
        for (const side of [-1, 1]) line([[axis + side * m(5.5 * k), z0], [axis + side * m(5.5 * k), z1]], JOINT, m(0.45));
      for (let v = z0 + m(6.9); v < z1; v += m(28.4)) line([[x0, v], [x1, v]], JOINT, m(1.2));
      line([[axis, z0 + m(2)], [axis, z1 - m(2)]], TACTILE, m(0.6));
      line([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], RIM, m(1.6)); // half of it shows
      ctx.beginPath();
      for (const [u, v, wide, deep] of solids) ctx.rect(u - wide / 2, v - deep / 2, wide, deep);
      for (const [color, width] of CONTACT) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/** Paint the aprons that reach into a rectangle of the map. `ctx` draws in map units. */
export function paintStationPaving(ctx, [x, z, w, d]) {
  function trace(outlines) {
    ctx.beginPath();
    for (const p of outlines) {
      p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.closePath();
    }
  }
  function stroke(color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (const { pads, outlines, box } of stationAprons) {
    if (box[0] >= x + w || box[1] <= x || box[2] >= z + d || box[3] <= z) continue;
    ctx.save();
    trace(outlines);
    stroke(RIM, m(1.2));
    ctx.fillStyle = PALE;
    ctx.fill();
    ctx.clip();
    // Every other slab is darker, in line with the entrance across the whole apron.
    const { frame } = pads[0],
      [u0, u1, v0, v1] = extent(outlines.flat().map(frame.local)),
      slabs = [];
    for (let i = 0; u0 + i * SLAB < u1; i++)
      for (let v = v0 + (i % 2) * SLAB; v < v1; v += 2 * SLAB)
        slabs.push(rectangle(frame, [u0 + i * SLAB, u0 + (i + 1) * SLAB, v, v + SLAB]));
    trace(slabs);
    ctx.fillStyle = DARK;
    ctx.fill();
    // One path for all walls, so that the shade does not add up where they meet.
    trace(pads.flatMap((pad) => pad.footings));
    for (const [color, width] of CONTACT) stroke(color, width);
    ctx.restore();
  }
}
