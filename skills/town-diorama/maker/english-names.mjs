// The English names of a town and its places, for readers of the page who know no Korean. A plan may tell them in
// `english`. All others are put together here from common words, and what is left is written as it sounds.

const HANGUL = /[가-힣]/,
  NOT_LATIN = /[가-힣\u3040-\u30ff\u3400-\u9fff]/;

const PHRASES = {
  "역 앞": "Station square", "역 앞 광장": "Station square", "역전 광장": "Station square", "철길 너머": "Beyond the railway", "강 건너": "Across the river", "강 건너편": "Across the river",
  "빨간 등대": "Red lighthouse", "하얀 등대": "White lighthouse", "물레방아": "Water mill",
};
const WORDS = {
  // What European towns have
  광장: "square", 시장: "market", 장터: "market", 오일장: "five-day market", 시청: "town hall", 읍사무소: "town office", 면사무소: "township office", 구청: "district office", 군청: "county office", 주민센터: "community centre",
  교회: "church", 예배당: "chapel", 성당: "church", 대성당: "cathedral", 축제장: "fairground", 튤립밭: "tulip field", 수도원: "monastery", 묘지: "cemetery", 종탑: "bell tower", 시계탑: "clock tower", 양파지붕: "onion-domed",
  성: "castle", 고성: "old castle", 성문: "town gate", 성벽: "town wall", 성곽: "town wall", 망루: "watchtower", 탑: "tower", 전망대: "lookout", 폐허: "ruins", 영주: "lord", 궁전: "palace", 저택: "manor",
  남문: "south gate", 북문: "north gate", 동문: "east gate", 서문: "west gate",
  풍차: "windmill", 방앗간: "mill", 농가: "farm", 농장: "farm", 포도밭: "vineyard", 과수원: "orchard", 목장: "pasture", 들판: "fields", 들: "fields", 논: "rice fields", 밭: "fields",
  기중기: "crane", 창고: "warehouses", 공방: "workshops", 음악당: "bandstand", 분수: "fountain", 정원: "garden", 온실: "greenhouse", 우물: "well", 빵집: "bakery", 여관: "inn", 카페: "café",
  트램: "tram", 정류장: "stop", 종점: "terminus", 차고: "depot", 마차: "carriages",
  // Water
  돌탑: "stone tower", 성터: "castle ruins", 운하: "canal", 강: "river", 강변: "riverside", 강가: "riverside", 개울: "stream", 하천: "stream", 천변: "streamside", 호수: "lake", 호숫가: "lakeside", 연못: "pond", 저수지: "reservoir", 폭포: "waterfall", 바다: "sea", 바닷가: "seaside", 해변: "beach", 해수욕장: "beach", 모래사장: "beach", 백사장: "beach",
  섬: "island", 만: "bay", 곶: "cape", 항구: "harbour", 항: "harbour", 부두: "quay", 선착장: "landing stage", 나루: "ferry landing", 나루터: "ferry landing", 방파제: "breakwater", 등대: "lighthouse", 요트: "yachts", 계류장: "marina", 포구: "harbour", 갯벌: "mudflats", 물놀이터: "bathing place", 물가: "waterside", 길가: "wayside", 조선소: "shipyard",
  // Ways
  역: "station", 짐마당: "goods yard", 기차역: "railway station", 지하철역: "subway station", 터미널: "bus terminal", 버스터미널: "bus terminal", 공항: "airport", 국제공항: "international airport", 다리: "bridge", 돌다리: "stone bridge", 나무다리: "wooden bridge", 대교: "bridge", 철교: "railway bridge", 육교: "footbridge", 고가도로: "flyover", 고가: "flyover", 지하차도: "underpass", 철길: "railway", 건널목: "level crossing", 사거리: "crossroads", 네거리: "crossroads", 로터리: "roundabout", 골목: "lanes", 거리: "street", 길: "road", 큰길: "main street", 산책로: "footpath", 케이블카: "cable car", 터널: "tunnel", 주차장: "car park",
  // Quarters and ground
  마을: "village", 언덕마을: "hillside village", 산비탈: "hillside", 산동네: "hillside quarter", 달동네: "hillside quarter", 동네: "quarter", 구시가: "old town", 구시가지: "old town", 신시가지: "new town", 신도시: "new town", 상가: "shops", 상점가: "shopping street", 번화가: "town centre", 시내: "town centre", 단지: "estate", 아파트: "apartments", 주택가: "houses", 한옥: "hanok", 한옥마을: "hanok village", 어촌: "fishing village", 먹자골목: "food street",
  산: "mountain", 뒷산: "hill behind the town", 앞산: "hill", 언덕: "hill", 비탈: "slope", 고개: "pass", 골짜기: "valley", 계곡: "valley", 숲: "wood", 솔숲: "pine wood", 공원: "park", 중앙공원: "central park", 풀밭: "meadow", 초원: "meadow", 빈터: "clearing", 놀이터: "playground",
  // What Korean towns have
  학교: "school", 초등학교: "primary school", 중학교: "middle school", 고등학교: "high school", 대학교: "university", 대학: "college", 유치원: "kindergarten", 캠퍼스: "campus", 도서관: "library", 박물관: "museum", 미술관: "art museum", 극장: "theatre", 영화관: "cinema", 문화회관: "culture hall", 마을회관: "village hall", 경로당: "senior centre", 문화센터: "culture centre", 회관: "hall",
  병원: "hospital", 의료원: "medical centre", 보건소: "health centre", 소방서: "fire station", 경찰서: "police station", 파출소: "police box", 지구대: "police box", 우체국: "post office", 은행: "bank", 법원: "court", 목욕탕: "bathhouse", 온천: "hot spring", 호텔: "hotel", 모텔: "motel", 백화점: "department store", 마트: "supermarket", 주유소: "petrol station",
  경기장: "stadium", 운동장: "sports ground", 체육관: "gymnasium", 야구장: "baseball ground", 축구장: "football ground", 테니스장: "tennis courts", 골프장: "golf course", 골프연습장: "driving range", 수영장: "swimming pool",
  공장: "factory", 공단: "industrial estate", 공업단지: "industrial estate", 물류센터: "logistics centre", 발전소: "power station", 굴뚝: "chimney", 급수탑: "water tower", 사일로: "silo", 공사장: "building site", 송전탑: "pylons",
  절: "temple", 산사: "mountain temple", 사찰: "temple", 정자: "pavilion", 향교: "Confucian school", 서원: "Confucian academy", 당산나무: "old village tree", 느티나무: "zelkova tree", 은행나무: "ginkgo tree", 소나무: "pine tree", 벚나무: "cherry tree", 배나무: "pear tree", 사과나무: "apple tree", 참나무: "oak tree", 버드나무: "willow tree", 나무숲: "wood",
  // Which one of them
  남쪽: "south", 북쪽: "north", 동쪽: "east", 서쪽: "west", 남: "south", 북: "north", 동: "east", 서: "west", 가운데: "middle", 중앙: "central", 중심: "central", 윗: "upper", 아랫: "lower", 위: "upper", 아래: "lower", 큰: "big", 작은: "small", 옛: "old", 오래된: "old", 새: "new", 높은: "high", 낮은: "low", 긴: "long", 둥근: "round", 첫째: "first", 둘째: "second",
  빨간: "red", 하얀: "white", 흰: "white", 푸른: "blue", 파란: "blue", 초록: "green", 노란: "yellow", 붉은: "red", 돌: "stone", 나무: "wooden", 석조: "stone", 목조: "wooden", 국립: "national", 시립: "city", 공공: "public", 종합: "general", 어시장: "fish market", 수산시장: "fish market", 꽃: "flower", 생선: "fish", 물: "water", 배: "boats", 정문: "main gate", 입구: "entrance", 안마당: "courtyard", 전망: "lookout",
};
/** Words of a single letter that may end a longer one, as others are too often a part of a name. */
const SHORT = new Set(["역", "산", "강", "섬", "성", "항", "길"]);
/** Words that only tell which one, and so end no longer word, as 나무 in the name of a tree, and 산사, as in the temple 금산사. */
const TELLING = new Set(["나무", "산사", "가운데", "중앙", "중심", "아래", "국립", "시립", "공공", "종합", "석조", "목조", "초록", "전망", "남쪽", "북쪽", "동쪽", "서쪽"]);
/** What stands behind a place in Korean and before it in English. */
const BESIDE = { 앞: "by", 옆: "beside", 뒤: "behind", 위: "above", 아래: "below", 너머: "beyond", 건너편: "across from", 근처: "near", 사이: "between" };

const FIRST = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"],
  MIDDLE = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"],
  LAST = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"],
  LINKED = { 1: "g", 2: "kk", 7: "d", 8: "r", 17: "b", 19: "s", 20: "ss", 22: "j", 23: "ch", 24: "k", 25: "t", 26: "p" }; // the last sound of a letter before a vowel
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** Korean in Latin letters, about as it sounds. */
export function romanised(text) {
  const parts = [...text].map((letter) => {
    const n = letter.codePointAt(0) - 0xac00;
    return n >= 0 && n < 11172 ? [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28] : letter;
  });
  return parts.map((part, i) => {
    if (typeof part === "string") return part;
    const [first, middle, last] = part,
      [next] = Array.isArray(parts[i + 1]) ? parts[i + 1] : [],
      [, , before] = Array.isArray(parts[i - 1]) ? parts[i - 1] : [];
    // ㄹ beside ㄹ or ㄴ sounds like two of it, as in Silla.
    const l = first === 5 && (before === 8 || before === 4);
    return (l ? "l" : FIRST[first]) + MIDDLE[middle] + (next === 11 ? (LINKED[last] ?? LAST[last]) : last === 4 && next === 5 ? "l" : LAST[last]);
  }).join("");
}

/** The English of one word: that of its parts as far as they are known, and the rest as a name. */
function inEnglish(word, names) {
  if (!HANGUL.test(word)) return word;
  if (names.has(word)) return names.get(word);
  if (Object.hasOwn(WORDS, word)) return WORDS[word];
  const [, one, link] = /^(.+)(와|과)$/.exec(word) ?? [];
  if (link && Object.hasOwn(WORDS, one)) return `${WORDS[one]} and`;
  if (word.length > 2 && word.endsWith("의")) return `${inEnglish(word.slice(0, -1), names)}'s`;
  for (let i = 1; i < word.length; i++) {
    const end = word.slice(i);
    if (Object.hasOwn(WORDS, end) && (end.length > 1 ? !TELLING.has(end) : SHORT.has(end))) return `${inEnglish(word.slice(0, i), names)} ${WORDS[end]}`;
  }
  return capital(romanised(word));
}
/** The name of a place in English. `names` holds the names that are known already. */
function placeOf(name, names) {
  const plain = name.trim().replaceAll(/\s+/g, " ");
  if (names.has(plain)) return names.get(plain);
  if (Object.hasOwn(PHRASES, plain)) return PHRASES[plain];
  if (!HANGUL.test(plain)) return plain;
  const words = plain.split(" "),
    told = (some) => some.map((word, i) => (word === "성" && i === 0 && some.length > 2 ? "St" : inEnglish(word, names))).join(" "),
    // The last one, as in 언덕 위 교회: the church above the hill.
    at = words.findLastIndex((word, i) => i > 0 && Object.hasOwn(BESIDE, word));
  if (at < 0) return capital(told(words));
  const where = `${BESIDE[words[at]]} the ${told(words.slice(0, at))}`;
  return capital(at === words.length - 1 ? where : `${told(words.slice(at + 1))} ${where}`);
}

/** The `title` of a plan and its `places`, in the order of its `sites3d`, in English. */
export function englishNames({ id, title, english = {}, sites3d = [] }) {
  const names = new Map(Object.entries(english).map(([name, told]) => [name, told.trim()])),
    own = names.get(title) ?? (NOT_LATIN.test(title) ? id.split("-").filter(Boolean).map(capital).join(" ") : title);
  // A station or a market is often named after the town.
  names.set(title, own);
  return {
    title: own,
    places: sites3d.map(([name]) => (!names.has(name) && HANGUL.test(title) && name.startsWith(title) ? `${own} ${placeOf(name.slice(title.length).trim(), names).split(" ").map(capital).join(" ")}` : placeOf(name, names))),
  };
}
