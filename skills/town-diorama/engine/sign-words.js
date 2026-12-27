// What the signs of a Korean town say, and their colours. shop-signs.js hangs them up and knows
// neither: another kind of town needs another file like this one.
//
// Only words for a trade, never a name: no shop here exists, and none may remind of one that does.
// A word that a chain has made its own does not belong here either, however common it is.

/** On the ground floor, by where a shop is. Words that stand twice are twice as common. */
export const street = {
  common: [
    "약국", "빵집", "분식", "김밥", "국밥", "칼국수", "치킨", "호프", "고깃집", "떡집", "정육점", "과일", "반찬", "슈퍼", "문구",
    "세탁소", "세탁소", "미용실", "미용실", "이발소", "안경", "꽃집", "옷수선", "철물점", "사진관", "열쇠", "자전거", "신발",
    "이불", "커피", "커피", "만두", "족발", "순대국", "시계", "부동산", "부동산", "편의점", "식당", "식당", "책방", "전파사", "떡볶이",
  ],
  water: ["횟집", "횟집", "횟집", "조개구이", "낚시", "건어물", "해물탕", "물회", "생선구이", "매운탕", "수산", "민박"],
  market: ["채소", "과일", "생선", "건어물", "방앗간", "반찬", "떡집", "정육점", "그릇", "한복", "이불", "순대국", "국수", "만두", "신발", "잡화"],
  works: ["공구", "철물점", "카센터", "타이어", "목공소", "식당", "자재", "간판", "유리", "용접"],
};
/** Upstairs. */
export const upstairs = [
  "학원", "학원", "영어학원", "수학학원", "피아노", "미술학원", "태권도", "치과", "치과", "의원", "내과", "한의원", "안과", "당구장", "노래방",
  "노래방", "독서실", "기원", "요가", "헬스", "세무사", "법무사", "스튜디오", "사무실", "만화방", "네일", "공방",
];
/** Upright, on boards that stick out from the wall. */
export const upright = ["노래방", "당구장", "학원", "치과", "약국", "호프", "식당", "의원", "한의원", "커피", "미용실", "태권도", "피아노", "여관", "국밥", "횟집"];
/** The shops of specialty-shops.js, in their order. */
export const specialty = ["커피", "편의점", "빵집", "피자", "찻집", "가구", "여관", "아이스크림", "꽃집", "책방"];

/** What is written on the glass of a shop, by its trade: what there is to eat, to buy or to have done, never whose. */
export const glassOf = {
  "부동산": ["매매", "전세", "월세"], "약국": ["처방", "조제", "영양제"], "안경": ["렌즈", "돋보기"], "세탁소": ["드라이", "다림질", "운동화"], "옷수선": ["수선", "지퍼"],
  "미용실": ["파마", "염색", "커트"], "이발소": ["이발", "염색"], "꽃집": ["꽃다발", "화분"], "사진관": ["증명", "여권", "액자"], "열쇠": ["도장", "번호키"], "시계": ["수리", "건전지"],
  "분식": ["라면", "튀김", "순대"], "떡볶이": ["튀김", "어묵"], "김밥": ["라면", "우동", "포장"], "국밥": ["수육", "포장"], "칼국수": ["수제비", "콩국수"], "식당": ["백반", "찌개", "포장"], "순대국": ["수육", "포장"],
  "만두": ["찐빵", "포장"], "치킨": ["생맥주", "배달"], "족발": ["보쌈", "배달"], "호프": ["생맥주", "안주"], "고깃집": ["삼겹살", "갈비", "냉면"], "국수": ["비빔", "포장"],
  "커피": ["라떼", "포장"], "빵집": ["식빵", "케이크"], "편의점": ["택배", "복권"], "슈퍼": ["잡곡", "택배"], "문구": ["복사", "팩스"], "책방": ["새책", "헌책"], "떡집": ["송편", "주문"], "과일": ["배달", "선물"], "정육점": ["한우", "삼겹살"], "반찬": ["김치", "주문"],
  "신발": ["할인", "운동화"], "자전거": ["수리", "대여"], "철물점": ["전구", "배관"], "전파사": ["수리", "전구"], "이불": ["할인", "베개"], "한복": ["맞춤", "대여"],
  "횟집": ["광어", "우럭", "포장"], "생선구이": ["백반", "포장"], "매운탕": ["포장", "예약"], "물회": ["포장", "예약"], "해물탕": ["아구찜", "예약"], "조개구이": ["새우", "생맥주"], "낚시": ["미끼", "대여"], "민박": ["빈방", "예약"], "건어물": ["오징어", "선물"],
  "카센터": ["정비", "세차"], "타이어": ["교환", "수리"], "간판": ["현수막", "명함"], "유리": ["샷시", "거울"], "공구": ["대여", "수리"],
};
/** The same upstairs, for the line below the word on a board. */
export const underOf = {
  "학원": ["초등", "중등", "고등"], "영어학원": ["회화", "문법"], "수학학원": ["초등", "중등"], "피아노": ["성악", "작곡"], "미술학원": ["입시", "취미"], "태권도": ["품새", "줄넘기"],
  "치과": ["교정", "보철"], "의원": ["진료", "검진"], "내과": ["검진", "내시경"], "한의원": ["침", "한약"], "안과": ["검안", "수술"], "당구장": ["포켓", "국제식"], "노래방": ["최신곡", "단체석"],
  "독서실": ["일인석", "연중무휴"], "기원": ["바둑", "장기"], "요가": ["필라테스", "명상"], "헬스": ["운동", "샤워실"], "세무사": ["기장", "신고"], "법무사": ["등기", "상속"], "스튜디오": ["촬영", "대관"],
  "만화방": ["만화", "라면"], "네일": ["손", "발"], "공방": ["도자기", "체험"],
};
/** The colours of these letters. */
export const glassInks = ["#f4f1e6", "#f4f1e6", "#e9c04c", "#d2483a", "#7fb6c9"];
export const glassWords = [...new Set(Object.values(glassOf).flat())];

export const words = [...new Set([...Object.values(street).flat(), ...upstairs, ...specialty])];
export const uprightWords = [...new Set(upright)];

/**
 * Board, letters, and how much of each shines after dark: a box with a lamp in it, letters that
 * glow on a dark sheet, or a painted board below the light of the street. The last is how it is made, see sign-board.js.
 */
export const boards = [
  ["#eeeae0", "#2b4a7a", 0.42, 0.05, "box"],
  ["#efe9dc", "#a83a2e", 0.42, 0.05, "box"],
  ["#24416b", "#f4f1e8", 0.22, 0.95, "box"],
  ["#9c3a30", "#fbf3e2", 0.24, 0.95, "box"],
  ["#2f5d4a", "#f5f1e4", 0.2, 0.95, "box"],
  ["#33383b", "#f2dfb4", 0, 1, "raised"],
  ["#33383b", "#f4f3ee", 0, 1, "raised"],
  ["#dba63c", "#3a2a1c", 0.55, 0, "box"],
  ["#5f8f92", "#fbf8ee", 0.24, 0.9, "box"],
  ["#6b4a35", "#f3e3c4", 0.12, 0.5, "lamps"],
  ["#d9cfba", "#4a3b2e", 0.2, 0.05, "lamps"],
  ["#c5673f", "#fff6e6", 0.26, 0.95, "box"],
  ["#d8d6cf", "#a83a2e", 0, 1, "raised"],
  ["#35443f", "#e6a53c", 0.12, 0.5, "lamps"],
  ["#2f4358", "#f2c75c", 0, 1, "raised"],
];
/** Trades that people know by a colour, as places in `boards`. */
export const usual = { "약국": [1, 4], "치과": [0, 8], "의원": [0, 4], "내과": [0], "한의원": [9, 4], "정육점": [3], "횟집": [2, 0], "책방": [4, 9], "커피": [5, 9], "이발소": [0, 3], "꽃집": [4], "떡집": [10, 9], "부동산": [7, 0], "분식": [11, 7], "떡볶이": [3, 11] };

/** What some of them put out on the pavement, the best first, see shop-goods.js. The others have a board with a menu. */
export const goodsOf = {
  "과일": ["fruit"], "채소": ["greens"], "슈퍼": ["fruit", "table"], "반찬": ["dry"], "떡집": ["dry"], "떡볶이": ["cart", "table"], "분식": ["cart", "table"], "만두": ["cart"],
  "생선": ["fish"], "수산": ["fish"], "횟집": ["fish", "table"], "해물탕": ["fish"], "조개구이": ["table", "fish"], "건어물": ["dry"], "잡화": ["tools", "dry"],
  "꽃집": ["flowers"], "호프": ["table"], "치킨": ["scooter", "table"], "피자": ["scooter"], "족발": ["scooter"], "고깃집": ["table"], "커피": ["table"], "편의점": ["table"],
  "식당": ["scooter"], "철물점": ["tools"], "공구": ["tools"], "자재": ["tools"], "그릇": ["tools"], "세탁소": ["scooter"], "낚시": ["tools"], "열쇠": ["scooter"], "아이스크림": ["table"],
};

/**
 * Round lamps that stick out above the doors, as in the lanes of a market: how many of the shops have one by where they are,
 * and how these look, each as a board above, but never green and white, as that recalls a brand. Only words of up to `most` letters fit into the circle.
 */
export const round = {
  share: { market: 0.75, water: 0.4, common: 0.16, works: 0 }, most: 3,
  looks: [["#f4f1e6", "#b8392f"], ["#f4f1e6", "#5a3a24"], ["#f4f1e6", "#2b4a7a"], ["#3d4560", "#fbf8ee"], ["#c04a38", "#fff6e6"], ["#e3b04a", "#3a2a1c"]].map(([board, ink]) => ({ board, ink, shine: [0.62, 0.1] })),
};

/** Who has a striped pole beside the door, and its colours. */
export const barbers = new Set(["이발소", "미용실"]);
export const pole = { board: "#f3f1ea", ink: "#b8392f", shine: [0.5, 0.6] };

/** Whether a canvas has them depends on the computer; the last is always there. */
export const letters = [
  '800 PXpx "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", sans-serif',
  '700 PXpx "Batang", "AppleMyungjo", "Noto Serif KR", "Noto Serif CJK KR", serif',
];
/** Trades with old-fashioned letters. */
export const serif = new Set(["한의원", "떡집", "한복", "찻집", "책방", "국밥", "방앗간", "기원", "여관", "공방"]);
