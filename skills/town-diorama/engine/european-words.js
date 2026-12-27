// What the signs of an old European town say, in place of sign-words.js and with the same parts. Only words
// for a trade, never a name: no shop here exists. They are painted on boards of wood, and few shine at night.
import * as korean from "./sign-words.js";

export const street = {
  common: [
    "Bäckerei", "Bäckerei", "Café", "Café", "Konditorei", "Apotheke", "Blumen", "Bücher", "Käse", "Wein", "Metzgerei", "Gasthaus", "Gasthaus",
    "Uhren", "Optik", "Friseur", "Schuhe", "Hüte", "Töpferei", "Tee", "Schneiderei", "Antiquitäten", "Spielzeug", "Honig", "Seifen", "Obst",
  ],
  water: ["Fisch", "Gasthaus", "Café", "Wein", "Bootsverleih"],
  market: ["Obst", "Gemüse", "Käse", "Blumen", "Bäckerei", "Honig", "Wein", "Metzgerei", "Gewürze", "Café"],
  works: ["Schmiede", "Tischlerei", "Töpferei", "Holz", "Werkzeug"],
};
/** People live upstairs. */
export const upstairs = [];
export const upright = [];
export const specialty = ["Café", "Obst", "Bäckerei", "Gasthaus", "Tee", "Holz", "Gasthaus", "Eis", "Blumen", "Bücher"];
export const glassOf = {};
export const underOf = {};
export const glassInks = korean.glassInks;
export const glassWords = [];
export const words = [...new Set([...Object.values(street).flat(), ...specialty])];
export const uprightWords = [];
export const boards = [
  ["#3a2a20", "#e8cf94", 0, 0.35, "lamps"],
  ["#2c3f33", "#ecdcae", 0, 0.35, "lamps"],
  ["#54231d", "#f0dfb8", 0, 0.35, "lamps"],
  ["#26364a", "#ece4cc", 0, 0.35, "lamps"],
  ["#e9dfc6", "#4a3122", 0.1, 0.05, "lamps"],
  ["#d8c79c", "#3b2a20", 0.1, 0.05, "lamps"],
  ["#4b4a45", "#eee6d0", 0, 0.35, "lamps"],
];
export const usual = { "Apotheke": [1, 4], "Metzgerei": [2], "Blumen": [1], "Bücher": [1, 3], "Wein": [2, 0], "Fisch": [3], "Café": [0, 4], "Bäckerei": [5, 0] };
export const goodsOf = {
  "Obst": ["fruit"], "Gemüse": ["greens"], "Blumen": ["flowers"], "Café": ["table"], "Gasthaus": ["table"], "Konditorei": ["table"], "Eis": ["table"], "Fisch": ["fish"],
  "Käse": ["dry"], "Gewürze": ["dry"], "Töpferei": ["tools"], "Werkzeug": ["tools"], "Wein": ["table"], "Honig": ["dry"],
  "Bäckerei": ["bike"], "Bücher": ["bike"], "Metzgerei": ["bike"], "Schuhe": ["bike"], "Tee": ["bike"], "Friseur": ["bike"], "Uhren": ["bike"],
};
/** Guilds hung a disc over the door. */
export const round = { ...korean.round, share: { market: 0.4, water: 0.3, common: 0.3, works: 0 }, most: 4, looks: [["#3a2a20", "#e8cf94"], ["#e9dfc6", "#54231d"], ["#2c3f33", "#ecdcae"]].map(([board, ink]) => ({ board, ink, shine: [0.05, 0.3] })) };
export const barbers = new Set(["Friseur"]);
export const pole = korean.pole;
export const letters = [
  '700 PXpx "Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Noto Serif", serif',
  '700 PXpx Georgia, "Noto Serif", serif',
];
export const serif = new Set();
