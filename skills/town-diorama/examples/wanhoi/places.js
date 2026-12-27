export * from "#engine/blank/places.js";
import { footbridge } from "#engine/hong-kong/footbridge.js";
import { ferry, ferryPier, junk } from "#engine/hong-kong/harbour.js";
import { nightMarket } from "#engine/hong-kong/market.js";

export const sites = [
  footbridge("station-walk", -31, 22),
  nightMarket("banyan-market", -62, -33, 9, "青榕夜市"),
  nightMarket("banyan-market-south", -62, 34, 67, "青榕夜市"),
  ferryPier("ferry-pier", 7, 151, "灣海渡輪碼頭"),
  ferry("ferry-in", 7, 168),
  ferry("ferry-out", -74, 216, 1),
  junk("red-sails", 82, 214),
];
