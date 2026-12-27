// The small pictures beside the words of shop-signs.js: plain shapes for a trade, never the mark of
// anybody. Each is drawn white on black in a square of 24 by 24, as a list of strokes and fills.
//
// ["fill", points] and ["cut", points] are polygons, ["disc", x, y, r] and ["dent", x, y, r] are round,
// ["line", points, width] is a stroke, ["ring", x, y, r, width, from?, to?] one around a point, with angles in half turns.
// "cut", "dent" and "score" (a line) take away what is there.

import { italian } from "./european-words.js";

const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const wheel = (x, y, r) => [["ring", x, y, r, 1.8], ["disc", x, y, 1.4]];

export const icons = {
  cup: [["fill", [[4, 9], [17, 9], [15.5, 20], [5.5, 20]]], ["ring", 17, 13, 3, 1.7, -0.5, 0.5], ["line", [[8, 3], [8, 6.5]], 1.6], ["line", [[12.5, 3], [12.5, 6.5]], 1.6]],
  bowl: [["fill", [[2, 11], [22, 11], [20, 16], [16, 19.5], [8, 19.5], [4, 16]]], ["fill", box(8, 19, 16, 21.5)], ["line", [[9, 3], [9, 8]], 1.6], ["line", [[13, 3], [13, 8]], 1.6], ["line", [[17, 3], [17, 8]], 1.6]],
  bread: [["disc", 7.5, 10, 4.8], ["disc", 16.5, 10, 4.8], ["fill", box(7, 5.2, 17, 11)], ["fill", box(5, 10, 19, 20)], ["score", [[9, 9], [9, 15]], 1.4], ["score", [[15, 9], [15, 15]], 1.4]],
  leg: [["disc", 9.5, 9.5, 6.8], ["line", [[12, 12], [19, 19]], 3.4], ["disc", 20.6, 18.6, 2], ["disc", 18.6, 20.6, 2], ["score", [[6, 9], [9, 6]], 1.3]],
  fish: [["fill", [[2, 12], [5, 8], [10, 6], [15, 9], [22, 5], [20, 12], [22, 19], [15, 15], [10, 18], [5, 16]]], ["dent", 6.5, 11, 1.3], ["score", [[10, 8.5], [11.4, 12], [10, 15.5]], 1.2]],
  fire: [["fill", [[12, 2], [16.5, 8], [18, 6.5], [20, 13], [18.5, 18.5], [14.5, 22], [9.5, 22], [5.5, 18.5], [4, 13], [7, 8], [9, 10]]], ["cut", [[12, 11.5], [15.5, 16.5], [14, 20], [10, 20], [8.7, 16.5]]]],
  mug: [["fill", box(5, 8, 15.5, 21)], ["ring", 16, 14, 3.6, 1.9, -0.5, 0.5], ["disc", 6.5, 6.5, 3.1], ["disc", 11, 5.4, 3.4], ["disc", 15, 6.8, 2.8], ["score", [[8.5, 11.5], [8.5, 18.5]], 1.4], ["score", [[12, 11.5], [12, 18.5]], 1.4]],
  cake: [["fill", [[3, 13], [21, 9], [21, 20], [3, 20]]], ["score", [[3, 16.4], [21, 14.6]], 1.3], ["disc", 13, 7, 2.6], ["line", [[13, 5], [15, 2]], 1.2]],
  scissors: [["ring", 6.5, 18, 3.2, 1.9], ["ring", 17.5, 18, 3.2, 1.9], ["line", [[8.4, 15.4], [17, 3]], 2.2], ["line", [[15.6, 15.4], [7, 3]], 2.2]],
  glasses: [["ring", 6.5, 13, 4.2, 1.9], ["ring", 17.5, 13, 4.2, 1.9], ["line", [[10.4, 12], [13.6, 12]], 1.7], ["line", [[2.6, 11.6], [4, 7]], 1.6], ["line", [[21.4, 11.6], [20, 7]], 1.6]],
  tooth: [["disc", 8, 8, 5], ["disc", 16, 8, 5], ["fill", [[4, 11], [3.2, 8], [20.8, 8], [20, 11], [17, 21.5], [14.6, 21.5], [12.8, 15], [11.2, 15], [9.4, 21.5], [7, 21.5]]], ["dent", 12, 2.6, 1.8]],
  heart: [["disc", 7.4, 8.6, 5], ["disc", 16.6, 8.6, 5], ["fill", [[2.9, 11], [12, 7], [21.1, 11], [12, 21.5]]], ["score", [[1, 12], [8, 12], [10.4, 8], [13.4, 16], [15.4, 12], [23, 12]], 1.5]],
  pill: [["line", [[7.5, 16.5], [16.5, 7.5]], 8.4], ["disc", 7.5, 16.5, 4.2], ["disc", 16.5, 7.5, 4.2], ["cut", [[10.4, 10.9], [11.3, 10], [14, 12.7], [13.1, 13.6]]]],
  eye: [["fill", [[1.5, 12], [6, 7.4], [12, 5.6], [18, 7.4], [22.5, 12], [18, 16.6], [12, 18.4], [6, 16.6]]], ["dent", 12, 12, 4.6], ["disc", 12, 12, 2.6]],
  leaf: [["fill", [[4, 20], [3.6, 12], [8, 5.6], [20.5, 3.5], [18.5, 15], [12, 20], [6.5, 19]]], ["score", [[5, 19], [15.5, 8.5]], 1.5]],
  book: [["fill", [[2, 5], [7, 4], [11.3, 6], [11.3, 20], [7, 18], [2, 19]]], ["fill", [[22, 5], [17, 4], [12.7, 6], [12.7, 20], [17, 18], [22, 19]]]],
  pencil: [["line", [[8, 16], [18.5, 5.5]], 5.4], ["fill", [[3.2, 20.8], [5, 14.4], [9.6, 19]]], ["score", [[14, 6.2], [17.8, 10]], 1.3]],
  palette: [["disc", 11, 11, 8.6], ["disc", 13, 14, 8], ["dent", 16.5, 17.4, 2.7], ["dent", 6.8, 10, 1.7], ["dent", 10.6, 6.6, 1.7], ["dent", 15.4, 8, 1.7]],
  note: [["disc", 7, 18, 3.6], ["disc", 17, 16, 3.6], ["line", [[9.7, 18], [9.7, 5.5]], 1.8], ["line", [[19.7, 16], [19.7, 3.5]], 1.8], ["line", [[9, 6.4], [20.4, 4.2]], 3.6]],
  mike: [["disc", 15.5, 7.5, 5], ["line", [[12.5, 10.5], [4.5, 20.5]], 3.8], ["score", [[10.2, 9.2], [14, 13]], 1.4]],
  key: [["ring", 7.5, 8, 4.2, 2.6], ["line", [[10.6, 11], [20, 20.4]], 2.6], ["line", [[16, 16.4], [18.8, 13.6]], 2.3]],
  house: [["fill", [[12, 2.5], [22.5, 11.5], [1.5, 11.5]]], ["fill", box(4.5, 11, 19.5, 21)], ["cut", box(10, 14, 14, 21)]],
  shirt: [["fill", [[8, 3.5], [16, 3.5], [22.5, 8], [20, 12.4], [17.4, 11], [17.4, 21], [6.6, 21], [6.6, 11], [4, 12.4], [1.5, 8]]], ["dent", 12, 3, 2.8]],
  flower: [...[0, 1, 2, 3, 4].map((k) => ["disc", 12 + 4.7 * Math.sin(k * 1.2566), 9 - 4.7 * Math.cos(k * 1.2566), 3.5]), ["dent", 12, 9, 2.1], ["line", [[12, 15], [12, 22]], 1.7], ["line", [[12, 21], [16.5, 17.5]], 2]],
  apple: [["disc", 8.6, 13.4, 6], ["disc", 15.4, 13.4, 6], ["fill", [[5, 17.5], [19, 17.5], [15, 21.6], [9, 21.6]]], ["line", [[12, 8.6], [13.4, 3]], 1.7]],
  bag: [["fill", [[4.5, 8], [19.5, 8], [21, 21.5], [3, 21.5]]], ["ring", 12, 8, 4.2, 1.7, 1, 2]],
  wrench: [["line", [[6, 18], [15.5, 8.5]], 4], ["disc", 16.8, 7.2, 5], ["cut", [[16, 8], [18.6, 0.6], [23.4, 5.4]]], ["dent", 6, 18, 1.1]],
  bike: [...wheel(6, 15.5, 4.2), ...wheel(18, 15.5, 4.2), ["line", [[6, 15.5], [9.5, 8.5], [15.6, 8.5], [18, 15.5]], 1.5], ["line", [[9.5, 8.5], [12, 15.5], [15.6, 8.5]], 1.5], ["line", [[14.4, 6], [17.4, 6]], 1.5]],
  tyre: [["ring", 12, 12, 8.2, 4], ["ring", 12, 12, 3, 1.4]],
  shoe: [["fill", [[2.5, 8], [8.5, 7], [12, 11.5], [19, 13.4], [21.8, 16.4], [21.8, 18.8], [2.5, 18.8]]], ["score", [[2, 16.4], [22, 16.4]], 1.1]],
  clock: [["ring", 12, 12, 8.8, 2], ["line", [[12, 6.6], [12, 12], [16, 14]], 1.9]],
  camera: [["fill", box(2.5, 7, 21.5, 19.5)], ["fill", box(8, 4, 16, 8)], ["dent", 12, 13, 4.4], ["disc", 12, 13, 2.6]],
  weights: [["fill", box(3.5, 6.5, 7.5, 17.5)], ["fill", box(16.5, 6.5, 20.5, 17.5)], ["line", [[1.5, 12], [22.5, 12]], 2.4]],
  ball: [["disc", 12, 12, 9.4], ["dent", 13.6, 9.6, 4.4], ["line", [[12, 7.6], [13.9, 7], [13.9, 12.2]], 1.4]],
  bulb: [["disc", 12, 9.4, 6.6], ["fill", [[8.4, 13], [15.6, 13], [14.6, 17.5], [9.4, 17.5]]], ["fill", box(9.4, 18.6, 14.6, 21.6)]],
  moon: [["disc", 11, 12, 9], ["dent", 15.4, 9.4, 7.4]],
  cone: [["disc", 12, 7.6, 5.6], ["fill", [[6.8, 12], [17.2, 12], [12, 22.5]]], ["score", [[6, 11.6], [18, 11.6]], 1]],
};

/** Which one goes with a word. Those without one have only letters. */
export const iconOf = Object.fromEntries(Object.entries({
  cup: "커피 찻집", bowl: "분식 국밥 칼국수 순대국 떡볶이 식당 국수 만두 매운탕 해물탕 그릇 김밥", bread: "빵집 떡집", leg: "치킨 족발", fish: "횟집 건어물 물회 생선구이 생선 수산 낚시", fire: "고깃집 조개구이 정육점 용접",
  mug: "호프", cake: "피자", scissors: "미용실 이발소", glasses: "안경", tooth: "치과", heart: "의원 내과", pill: "약국", eye: "안과", leaf: "한의원 채소 반찬 방앗간", book: "책방 독서실 만화방 영어학원",
  pencil: "학원 수학학원 문구", palette: "미술학원 공방", note: "피아노", mike: "노래방", key: "열쇠", house: "부동산 민박 자재", shirt: "세탁소 옷수선 한복", flower: "꽃집 네일", apple: "과일", bag: "슈퍼 편의점 잡화",
  wrench: "철물점 공구 카센터 목공소", bike: "자전거", tyre: "타이어", shoe: "신발", clock: "시계", camera: "사진관 스튜디오", weights: "헬스 태권도", ball: "당구장", bulb: "전파사", moon: "이불 여관", cone: "아이스크림",
}).concat(Object.entries({
  // Those of european-words.js.
  cup: "Café Tee", bread: "Bäckerei", cake: "Konditorei", pill: "Apotheke", flower: "Blumen", book: "Bücher", mug: "Gasthaus Wein", clock: "Uhren", glasses: "Optik", scissors: "Friseur",
  shoe: "Schuhe", shirt: "Schneiderei", fish: "Fisch", apple: "Obst", leaf: "Gemüse", wrench: "Schmiede Tischlerei Werkzeug", cone: "Eis",
})).flatMap(([icon, list]) => list.split(" ").flatMap((word) => [[word, icon], ...(italian[word] ? [[italian[word], icon]] : [])])));

/** Draws one into the square of `size` pixels at x, y, in white and black. */
export function drawIcon(ctx, name, x, y, size) {
  const k = size / 24,
    trace = (points) => {
      ctx.beginPath();
      points.forEach(([u, v], i) => (i ? ctx.lineTo(x + u * k, y + v * k) : ctx.moveTo(x + u * k, y + v * k)));
    };
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [kind, ...o] of icons[name]) {
    ctx.fillStyle = ctx.strokeStyle = ["cut", "dent", "score"].includes(kind) ? "#000" : "#fff";
    if (kind === "fill" || kind === "cut") {
      trace(o[0]);
      ctx.closePath();
      ctx.fill();
    } else if (kind === "disc" || kind === "dent") {
      ctx.beginPath();
      ctx.arc(x + o[0] * k, y + o[1] * k, o[2] * k, 0, Math.PI * 2);
      ctx.fill();
    } else {
      if (kind === "ring") {
        const [u, v, r, , from = 0, to = 2] = o;
        ctx.beginPath();
        ctx.arc(x + u * k, y + v * k, r * k, from * Math.PI, to * Math.PI);
      } else trace(o[0]);
      ctx.lineWidth = (kind === "ring" ? o[3] : o[1]) * k;
      ctx.stroke();
    }
  }
  ctx.restore();
}
