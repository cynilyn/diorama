// Storeys that the plan tells, for the window rows of facadeShader. They travel in
// the `facade` code of a wall as 8 * floors + type + seed, so they need no attribute.

/** Storeys above ground if they suit the height `h` in metres, else 0: fit rows as before. */
export function plausibleFloors({ floors, h, type }) {
  if (!Number.isInteger(floors) || floors < 1 || floors > 200) return 0;
  const storey = h / floors,
    // Halls may be a single tall storey, homes never are.
    most = type === 3 ? 16 : type === 1 ? 4.5 : floors === 1 ? 12 : 6.5;
  return storey >= 2.3 && storey <= most ? floors : 0;
}

/** `kind` = type + seed. Without storeys it stays as it is, below 8. */
export function withFloors(kind, floors) {
  if (!floors) return kind;
  // On the steps that the shader rounds seeds to, so large codes lose nothing.
  const type = Math.floor(kind);
  return 8 * floors + type + Math.round((kind - type) * 511) / 511;
}
