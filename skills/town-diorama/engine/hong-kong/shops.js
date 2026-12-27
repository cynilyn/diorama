import { neonShare } from "./night.js";

// Painted fascia boards and double-sided projecting lightboxes for Hong Kong streets.
const trades = {
  common: ["茶餐廳", "燒味飯店", "雲吞麵", "涼茶舖", "餅家", "粥麵店", "士多", "藥房", "冰室", "五金水電", "洗衣店", "理髮店", "鮮果店", "印刷公司"],
  water: ["海鮮酒家", "海味行", "魚蛋粉", "漁具行", "粥品", "艇仔粥"],
  market: ["鮮果店", "菜檔", "魚蛋粉", "凍肉店", "南貨行", "燒臘店", "雜貨舖"],
  works: ["五金行", "車房", "水電工程", "玻璃行", "電器行"],
};
const specialty = ["咖啡室", "便利店", "餅家", "薄餅店", "茶樓", "傢俬店", "賓館", "雪糕店", "花店", "書局"];
const upstairs = ["麻雀館", "海鮮酒家", "中醫診所", "鐘錶行", "茶樓", "大押", "賓館", "裁縫店", "金飾珠寶", "攝影公司", "眼鏡公司", "粵菜酒樓", "跌打", "桌球室", "桑拿", "財務", "補習社", "電腦商場", "夜總會", "冰室"];
export const hkWords = [...Object.values(trades).flat(), ...specialty, ...upstairs];
// Linear light. The atlas already has mipmaps: a coarser level supplies the soft
// glow between strokes without another map, draw call, or full-screen pass.
export const neonLighting = `
        float edge = min(vPanel.z-abs(vPanel.x),vPanel.w-abs(vPanel.y));
        float blur = max(fwidth(edge),.003);
        float halo = texture2D(map,vMapUv,2.4).r;
        vec3 baseLight=diffuseColor.rgb*vec3(1.,.93,.82)*mix(max(vShine.x,0.),vShine.y,letter);
        if(vPanel.z>0. && darkness>0.){
          vec3 cyan=vec3(.008,.94,1.14), rose=vec3(1.35,.018,.29);
          vec3 gold=vec3(1.35,.57,.034), red=vec3(1.55,.063,.014);
          bool cool=vColor.b>vColor.r;
          vec3 tube=cool?(vColor.g>vColor.b?cyan:gold):
            (vColor.g>.35?red:vColor.b>.025?rose:gold);
          vec3 rim=cool?(vColor.g>vColor.b?gold:cyan):
            (vColor.g>.35?gold:vColor.b>.025?cyan:rose);
          float distanceToTube=abs(edge-min(.09,vPanel.w*.17));
          float line=clamp((.026-distanceToTube)/blur+.5,0.,1.)*min(1.,.052/blur);
          float spill=exp(-distanceToTube*13.)*min(1.,.24/blur);
          // A pale board is a box of light, and its letters stay dark.
          float ink=!cool&&vColor.g>.35?0.:1.;
          vec3 light=tube*(letter*1.62+halo*.21)*ink+rim*(line*1.15+spill*.15);
          light+=vec3(.22,.17,.15)*letter*letter*ink+vColor.rgb*.018;
          diffuseColor.rgb*=1.-.88*darkness*${neonShare};
          baseLight=mix(baseLight,light,${neonShare});
        }
        totalEmissiveRadiance+=baseLight*darkness;`;
/** How many of every hundred shops that could have a projecting sign go without. */
const SHY = { common: 0.4, water: 0.45, market: 0.22, works: 0.6 };
const enamel = [
  ["#c5251f", "#fff4c5"], ["#106052", "#fff2c9"], ["#ffce43", "#a41619"],
  ["#fff1ce", "#c71e19"], ["#164a77", "#fff3d7"], ["#912536", "#ffd259"],
  // Letters shine on a dark board, and stay dark on one that shines itself.
].map(([board, ink]) => ({ board, ink, shine: ["#ffce43", "#fff1ce"].includes(board) ? [0.5, 0.05] : [0.48, 1.2] }));

export function hongKongSigns({ x, z, metres, ground, sides }, trade, compact, noise, wordOf) {
  const signs = [];
  sides.forEach(({ faces, length, units, slots = [] }, side) => {
    if (!faces) return;
    const run = length / units;
    const shops = slots.length ? slots : Array.from({ length: units }, (_, i) => ({ mid: (i + 0.5) * run, half: run / 2 }));
    shops.forEach(({ mid, half, type }, i) => {
      const seed = x * 7 + side * 31 + i * 5;
      const paint = (k) => enamel[Math.floor(noise(seed + k, z) * enamel.length)];
      const word = type === undefined ? wordOf(trades[trade], seed) : specialty[type];
      signs.push({ side, s: mid, y: ground - (slots.length ? 0.58 : 0.29), wide: slots.length ? Math.min(half * 1.2, 5.2) : 2 * half - 0.25,
        tall: slots.length ? 0.62 : 1.05, word, look: paint(0), lip: slots.length ? 0.5 : undefined });
      // Signs project from the ends of shops, at least one shop apart, and some hang one above the other.
      if (i % 2 || compact && i || noise(seed, z + 2) < SHY[trade]) return;
      // A bus may pass below the projecting lightbox, including its steel support.
      let bottom = Math.max(5.4, ground + 0.5 + Math.min(4.5, (metres - ground) * 0.3) * noise(z, seed));
      for (let k = 0; k < (compact ? 1 : 3) && (!k || noise(seed + k, z + 7) < 0.5); k++) {
        const name = !k && noise(seed, z + 4) < 0.45 ? word : wordOf(upstairs, seed + 1 + k * 3);
        const horizontal = length >= 7 && noise(seed + k * 3, z + 10) > 0.5;
        const wide = horizontal ? 2.7 + 0.95 * noise(seed + k, z + 12) : 2.08;
        const tall = Math.min(metres - bottom - 0.2, horizontal ? 1.08 : name.length * 1.14 + 0.36);
        if (tall < (horizontal ? 0.95 : 2)) return;
        signs.push({ side, s: mid - half + 0.42, y: bottom + tall / 2, wide, horizontal, tall, word: name, upright: true, look: paint(3 + k * 2) });
        bottom += tall + 0.3 + 0.9 * noise(seed + k, z + 14);
      }
    });
  });
  return signs;
}
