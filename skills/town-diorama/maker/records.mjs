// Compact binary records of outlines and lines, stored as base64: zigzag varint deltas, with
// `precision` steps in a unit. decode() of engine/region.js reads them.

class Writer {
  bytes = [];
  x = 0;
  z = 0;
  constructor(precision) {
    this.precision = precision;
  }
  uint(n) {
    while (n > 127) {
      this.bytes.push((n & 127) | 128);
      n >>>= 7;
    }
    this.bytes.push(n);
  }
  points(list) {
    let last;
    const q = list
      .map((at) => at.map((n) => Math.round(n * this.precision)))
      .filter((p) => {
        const keep = !last || p[0] !== last[0] || p[1] !== last[1];
        if (keep) last = p;
        return keep;
      });
    this.uint(q.length);
    for (const [x, z] of q) {
      for (const d of [x - this.x, z - this.z]) this.uint(d < 0 ? -2 * d - 1 : 2 * d);
      this.x = x;
      this.z = z;
    }
  }
}

/** The `items` as { count, data }. `write(writer, item)` puts one of them in by uint() and points(). */
export function encodeRecords(items, precision, write) {
  const writer = new Writer(precision);
  for (const item of items) write(writer, item);
  return { count: items.length, data: Buffer.from(writer.bytes).toString("base64") };
}
