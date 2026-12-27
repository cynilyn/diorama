// The tilled ground below the vines of the vineyards of a plan: warm earth with grass between the lines, so that
// a vineyard lies in a meadow or a wood as a piece of worked land.
const EARTH = "#a29c5c",
  GRASS = "#86984e",
  RIM = 0.7, // metres of mown grass around all of it, on which one walks
  APART = 2.7; // from line to line at most, which the grass between them fills

/** Paint them on a context scaled to map units, of which one has `unit` metres. Lines are in metres. */
export function paintVineyards(ctx, landmarks, [x, z, w, d], { unit, detailed }) {
  const stroke = (row, color, metres) => {
    ctx.beginPath();
    row.forEach(([u, v], i) => (i ? ctx.lineTo(u / unit, v / unit) : ctx.moveTo(u / unit, v / unit)));
    ctx.strokeStyle = color;
    ctx.lineWidth = metres / unit;
    ctx.stroke();
  };
  const seen = ([u, v]) => u / unit > x - 0.1 && u / unit < x + w + 0.1 && v / unit > z - 0.1 && v / unit < z + d + 0.1;
  for (const { kind, rows } of landmarks) {
    if (kind !== "vineyard" || !rows.some((row) => row.some(seen))) continue;
    ctx.save();
    ctx.lineCap = "square"; // the lines end 1.6 m within the ring of the plan
    ctx.lineJoin = "round";
    for (const row of rows) stroke(row, GRASS, APART + 2 * RIM);
    if (detailed) for (const row of rows) stroke(row, EARTH, 1.5);
    ctx.restore();
  }
}
