// What the models are asked to make, and what has to be in it. `has` gets what facts() of score.mjs has found in the town.

/** What every European town needs: the theme, houses of its own and nothing that would be drawn as a Korean building. */
const european = {
  "유럽풍 테마": (o) => o.theme === "european",
  "유럽풍 구역만 쓴다": (o) => ["burgher", "row", "cottage", "chalet"].some((zone) => o.zones.has(zone)) && !["old", "village", "hamlet", "centre", "villa", "hill", "waterfront", "yard"].some((zone) => o.zones.has(zone)),
  "한국 건물이 없다": (o) => !o.known.size,
};
/** The sea of an island is told by the island alone. */
const atSea = (o) => o.keys.has("sea") || o.keys.has("island"),
  called = (o, name) => o.texts.some((text) => name.test(text)); // a model of its own has a name only
export const orders = {
  easy: {
    text: "논 한가운데 장터 마을. 400m 크기로 만들어 줘.",
    has: {
      "400m": (o) => o.size === 400, // Its own model of a market will do as well.
      시장: (o) => o.known.has("market") || o.texts.some((text) => /시장|장터|[^차동]장$/.test(text)), "논밭이 넓다": (o) => o.share("farmland") > 0.15, "바다가 없다": (o) => !o.keys.has("sea"),
    },
  },
  middle: {
    text: "강가의 오래된 읍내. 지하철역과 골프연습장이 있었으면 좋겠어.",
    has: {
      강: (o) => o.streams.has("river"), "오래된 동네": (o) => o.zones.has("old") || o.zones.has("village"), 지하철역: (o) => o.keys.has("subways"), 골프연습장: (o) => o.keys.has("ranges"), "400~600m": (o) => o.size >= 400 && o.size <= 600,
    },
  },
  hard: {
    text: "뒤에 산이 있고 앞에 항구가 있는 900m 도시. 철길을 넘어가는 고가도로, 경기장, 아파트 단지, 버스터미널, 대학이 꼭 있어야 해.",
    has: {
      "900m": (o) => o.size === 900, 산: (o) => o.high >= 50, 바다: (o) => o.keys.has("sea"), 항구: (o) => o.keys.has("quays") || o.keys.has("piers"), 철길: (o) => o.keys.has("rail"), 고가도로: (o) => o.keys.has("flyovers"),
      경기장: (o) => o.known.has("arena"), "아파트 단지": (o) => o.zones.has("estate") && o.types.has(1), 버스터미널: (o) => o.known.has("terminal"), 대학: (o) => o.known.has("campus"),
    },
  },
  // Those of the European theme. The first leaves everything open.
  euvillage: { theme: "european", text: "유럽풍 작은 마을 하나 만들어 줘. 나머지는 알아서 해 줘.", has: { ...european, "400~600m": (o) => o.size >= 400 && o.size <= 600 } },
  eucanal: {
    theme: "european", text: "운하가 지나는 유럽풍 소도시. 트램도 다녔으면 좋겠어.",
    has: { ...european, 운하: (o) => o.streams.has("river") && o.keys.has("quays"), 트램: (o) => o.keys.has("trams") },
  },
  euhill: {
    theme: "european", text: "언덕 위에 성이 있고 비탈에 포도밭이 있는 유럽풍 마을.",
    has: { ...european, 언덕: (o) => o.high >= 15, 성: (o) => o.landmarks.has("castle") || o.landmarks.has("ruin") || o.texts.some((text) => /성|요새|망루/.test(text)), 포도밭: (o) => o.landmarks.has("vineyard") || o.texts.some((text) => /포도/.test(text)) },
  },
  euharbour: {
    theme: "european", text: "바닷가의 유럽풍 항구 마을. 등대와 시장이 서는 광장이 있으면 좋겠어.",
    has: { ...european, 바다: (o) => o.keys.has("sea"), 항구: (o) => o.keys.has("quays") || o.keys.has("piers"), 등대: (o) => o.tall.has("lighthouse") || o.texts.some((text) => /등대/.test(text)), 광장: (o) => o.landmarks.has("square") || o.texts.some((text) => /광장|시장/.test(text)) },
  },
  // Eight more, written after the skill had been mended with those four, to find what goes wrong elsewhere.
  euforest: {
    theme: "european", text: "숲으로 둘러싸인 산골짜기의 유럽풍 마을. 개울이 가운데를 흐르고 작은 예배당이 있어.",
    has: { ...european, 숲: (o) => o.share("wood") > 0.12, 산: (o) => o.high >= 20, 개울: (o) => o.streams.has("stream") || o.streams.has("river"), 예배당: (o) => o.landmarks.has("chapel") || o.landmarks.has("church") },
  },
  eurail: {
    theme: "european", text: "기차역이 있는 유럽풍 소도시. 역 앞에 광장이 있고 철길 너머에도 동네가 있어.",
    has: { ...european, 철길: (o) => o.keys.has("rail"), 역: (o) => o.keys.has("stations"), 광장: (o) => o.landmarks.has("square") },
  },
  euplain: {
    theme: "european", text: "밀밭 한가운데 있는 유럽풍 농촌 마을, 400m. 풍차가 두세 개 있으면 좋겠어.",
    has: { ...european, "400m": (o) => o.size === 400, "밭이 넓다": (o) => o.share("farmland") > 0.2, "풍차 두셋": (o) => o.count("windmill") === 2 || o.count("windmill") === 3 },
  },
  eucity: {
    theme: "european", text: "유럽풍 큰 도시, 800m. 강이 가운데를 지나고 다리가 세 개, 광장이 둘, 트램도 다녀.",
    has: { ...european, "800m": (o) => o.size === 800, 강: (o) => o.streams.has("river"), "다리 셋": (o) => o.bridges >= 3, 트램: (o) => o.keys.has("trams"), "광장 둘": (o) => o.count("square") >= 2 },
  },
  euisland: {
    theme: "european", text: "바다 위 작은 섬 전체가 유럽풍 마을인 디오라마. 꼭대기에 교회가 있어.",
    has: { ...european, 바다: atSea, 섬: (o) => o.keys.has("island"), 교회: (o) => o.landmarks.has("church") || o.landmarks.has("chapel"), 언덕: (o) => o.high >= 10 },
  },
  eulake: {
    theme: "european", text: "호숫가의 유럽풍 휴양 마을. 물가 산책로와 선착장, 카페가 늘어선 광장, 뒤에는 포도밭.",
    has: { ...european, 물: (o) => atSea(o) || o.streams.size > 0 || o.keys.has("ponds"), 산책로: (o) => o.keys.has("paths"), 선착장: (o) => o.keys.has("piers") || o.keys.has("quays"), 광장: (o) => o.landmarks.has("square"), 포도밭: (o) => o.landmarks.has("vineyard") },
  },
  euwalls: {
    theme: "european", text: "성벽으로 둘러싸인 중세 유럽 도시. 좁은 길이 구불구불하고 가운데에 큰 교회와 시장 광장이 있어.",
    has: { ...european, 성벽: (o) => o.places && o.walls, // a model of its own, as there is none to order
      교회: (o) => o.landmarks.has("church") || called(o, /교회|성당/), 광장: (o) => o.landmarks.has("square") || called(o, /광장/) },
  },
  euenglish: {
    theme: "european", text: "A small European wine town on a hillside above a river, 500 m, with an old ruin, a market square and a stone bridge.",
    has: { ...european, "500m": (o) => o.size === 500, 강: (o) => o.streams.has("river"), 다리: (o) => o.bridges >= 1, 언덕: (o) => o.high >= 15, 폐허: (o) => o.landmarks.has("ruin") || o.landmarks.has("castle"), 광장: (o) => o.landmarks.has("square"), 포도밭: (o) => o.landmarks.has("vineyard") },
  },
  // Six more, written after the skill had been mended with those above. Most ask for something that it has no model of.
  eualp: {
    theme: "european", text: "높은 산 아래 풀밭에 집이 띄엄띄엄 있는 알프스풍 산마을. 소와 양이 풀을 뜯고 작은 교회와 개울, 목조 다리가 있어.",
    has: { ...european, 산: (o) => o.high >= 25, "풀밭이 넓다": (o) => o.share("farmland") + o.share("meadow") + o.share("chalet") > 0.2, 교회: (o) => o.landmarks.has("church") || o.landmarks.has("chapel"), 개울: (o) => o.streams.size > 0, 다리: (o) => o.bridges >= 1 },
  },
  eudyke: {
    theme: "european", text: "네덜란드풍 물가 마을. 평평한 땅에 운하가 여러 갈래로 지나고 둑 위에 풍차가 서 있어. 배가 많았으면 좋겠어.",
    has: { ...european, 평지: (o) => o.high < 12, "물길 둘": (o) => o.streams.has("river") && o.keys.has("quays"), 풍차: (o) => o.landmarks.has("windmill") },
  },
  euabbey: {
    theme: "european", text: "강이 굽이도는 곳에 큰 수도원이 있는 유럽풍 마을. 수도원에는 안뜰과 약초밭이 있고 둘레는 포도밭이야.",
    has: { ...european, 강: (o) => o.streams.has("river"), 수도원: (o) => o.places || called(o, /수도원/), 포도밭: (o) => o.landmarks.has("vineyard") },
  },
  eubrick: {
    theme: "european", text: "백 년 전 유럽의 작은 공업 도시. 강가에 굴뚝이 있는 벽돌 공장과 제재소가 있고, 일꾼들의 줄집 동네와 기차역이 붙어 있어.",
    has: { ...european, 강: (o) => o.streams.has("river"), 공장: (o) => o.places || called(o, /공장|제재소/), 줄집: (o) => o.zones.has("row") || o.zones.has("terrace"), 역: (o) => o.keys.has("stations") },
  },
  eubay: {
    theme: "european", text: "가파른 비탈이 바다로 떨어지는 작은 만의 어촌. 알록달록한 집이 층층이 있고 방파제 안에 고깃배가 있어. 유럽풍으로.",
    has: { ...european, 바다: (o) => o.keys.has("sea"), 비탈: (o) => o.high >= 20, 항구: (o) => o.keys.has("quays") || o.keys.has("piers"), "남유럽 집": (o) => o.keys.has("south") },
  },
  eufair: {
    theme: "european", text: "가을 축제가 열린 유럽풍 마을. 마을 옆 풀밭에 회전목마와 천막, 긴 식탁이 있고 광장에는 장이 섰어. 500m.",
    has: { ...european, "500m": (o) => o.size === 500, 광장: (o) => o.landmarks.has("square"), 회전목마: (o) => o.places || called(o, /회전목마|축제/) },
  },
  euwinter: {
    theme: "european", text: "눈 덮인 겨울의 유럽 소도시. 광장에 성탄 장터와 큰 전나무가 있고, 언덕 위에 성이 보여. 500m.",
    has: { ...european, "500m": (o) => o.size === 500, 광장: (o) => o.landmarks.has("square"), "성": (o) => o.landmarks.has("castle") },
  },
  // Five that have little in common, to find what goes wrong again and again: `--orders estate,factory,slope,centre,valley`.
  estate: {
    text: "새로 지은 아파트 동네. 상가가 늘어선 넓은 길, 초등학교, 공원이 있으면 좋겠어.",
    has: { "아파트 단지": (o) => o.zones.has("estate") && o.types.has(1), 상가: (o) => o.zones.has("centre") || o.types.has(2), 학교: (o) => o.known.has("school"), 공원: (o) => o.keys.has("areas") || o.keys.has("playgrounds") },
  },
  factory: {
    text: "철길 옆 공장 도시. 공장과 창고가 많고, 일하는 사람들이 사는 오래된 동네가 붙어 있어.",
    has: { 철길: (o) => o.keys.has("rail"), 공장: (o) => o.zones.has("works"), 창고: (o) => o.zones.has("yard") || o.types.has(3), "오래된 동네": (o) => o.zones.has("old") },
  },
  slope: {
    text: "바다를 내려다보는 비탈 마을. 등대와 작은 항구, 케이블카가 있으면 좋겠어.",
    has: { 바다: (o) => o.keys.has("sea"), "비탈 마을": (o) => o.high >= 25 && (o.zones.has("hill") || o.zones.has("village")), 등대: (o) => o.keys.has("tall"), 항구: (o) => o.keys.has("quays") || o.keys.has("piers"), 케이블카: (o) => o.keys.has("cableCars") },
  },
  centre: {
    text: "빌딩이 많은 도시 한복판, 500m. 백화점, 병원, 지하철역이 꼭 있어야 해.",
    has: { "500m": (o) => o.size === 500, 한복판: (o) => o.zones.has("centre"), 백화점: (o) => o.known.has("store"), 병원: (o) => o.known.has("hospital"), 지하철역: (o) => o.keys.has("subways") },
  },
  valley: {
    text: "산골짜기 온천 마을. 여관 거리와 한옥이 있고, 개울이 가운데를 흘러.",
    has: { 산: (o) => o.high >= 25, 개울: (o) => o.streams.has("stream") || o.streams.has("river"), 여관: (o) => o.known.has("inn") || o.known.has("hotel"), 한옥: (o) => o.known.has("hanok"), "바다가 없다": (o) => !o.keys.has("sea") },
  },
  // Five more, which were written after the skill had been mended with those above: `--orders beach,rivers,college,plain,island`.
  beach: {
    text: "모래사장이 긴 여름 바닷가. 숙소와 횟집이 늘어서 있고, 뒤에는 솔숲과 캠핑할 만한 풀밭이 있어.",
    has: { 바다: (o) => o.keys.has("sea"), 모래사장: (o) => o.zones.has("beach") || o.keys.has("areas"), 숙소: (o) => o.known.has("hotel") || o.known.has("inn"), 숲: (o) => o.zones.has("wood"), 가게: (o) => o.zones.has("waterfront") || o.zones.has("centre") },
  },
  rivers: {
    text: "두 강이 만나는 곳에 있는 도시, 700m. 다리가 여러 개 있고 기차가 철교로 강을 건너.",
    has: { "700m": (o) => o.size === 700, 강: (o) => o.streams.has("river"), 철길: (o) => o.keys.has("rail") },
  },
  college: {
    text: "대학가. 정문 앞에 술집과 옷가게 골목이 있고 원룸이 빽빽해. 축구장이랑 농구장도 있었으면.",
    has: { 대학: (o) => o.known.has("campus"), 가게: (o) => o.zones.has("centre") || o.zones.has("old"), 원룸: (o) => o.zones.has("villa"), 운동장: (o) => o.keys.has("pitches") },
  },
  plain: {
    text: "비닐하우스가 많은 들판과 작은 면 소재지. 간이역이 하나 있고 송전탑이 지나가.",
    has: { "논밭이 넓다": (o) => o.share("farmland") > 0.15, 철길: (o) => o.keys.has("rail"), 역: (o) => o.keys.has("stations"), 송전탑: (o) => o.keys.has("powerLines") },
  },
  island: {
    text: "작은 섬 하나가 통째로 보이는 디오라마. 어촌과 학교, 언덕 위 등대가 있어.",
    has: { 바다: atSea, 학교: (o) => o.known.has("school"), 등대: (o) => o.keys.has("tall"), 항구: (o) => o.keys.has("quays") || o.keys.has("piers") },
  },
  // Four of the Korean countryside, written after post offices, village halls and temple yards had come: `--orders temple,farm,town,pond`.
  temple: {
    text: "산속 절 아래 작은 마을. 절로 올라가는 길에 식당가와 주차장이 있고 옆으로 계곡이 흘러.",
    has: { 산: (o) => o.high >= 25, 절: (o) => o.known.has("hanok"), 주차장: (o) => o.keys.has("parking"), 계곡: (o) => o.streams.size > 0, 숲: (o) => o.zones.has("wood"), "바다가 없다": (o) => !o.keys.has("sea") },
  },
  farm: {
    text: "정자나무와 마을회관이 있는 시골 마을, 400m. 비닐하우스와 과수원이 있고 개울이 지나가.",
    has: { "400m": (o) => o.size === 400, 마을회관: (o) => o.known.has("hall") || called(o, /회관/), "시골집": (o) => o.zones.has("hamlet") || o.zones.has("village"), "논밭이 넓다": (o) => o.share("farmland") > 0.15, 개울: (o) => o.streams.size > 0 },
  },
  town: {
    text: "읍내 한가운데. 우체국, 지구대, 시장, 버스터미널이 걸어서 닿는 거리에 모여 있어.",
    has: { 우체국: (o) => o.known.has("post"), 지구대: (o) => o.known.has("police"), 시장: (o) => o.known.has("market"), 버스터미널: (o) => o.known.has("terminal") },
  },
  pond: {
    text: "저수지 둑 아래 논이 펼쳐진 마을. 낚시터와 작은 분교, 오래된 정미소가 있어.",
    has: { 저수지: (o) => o.keys.has("ponds") || (called(o, /저수지|못|제방|둑/) && (o.streams.size > 0 || o.places)), "논밭이 넓다": (o) => o.share("farmland") > 0.15, 분교: (o) => o.known.has("school"), 정미소: (o) => o.places || called(o, /정미소|방앗간/) },
  },
  // In another language than the skill is written in. Its answer should be in that as well.
  english: {
    text: "An old fishing village by the sea, 400 m, with a small harbour, a lighthouse and a market.",
    has: { "400m": (o) => o.size === 400, 바다: (o) => o.keys.has("sea"), 항구: (o) => o.keys.has("quays") || o.keys.has("piers"), 등대: (o) => o.keys.has("tall"), 시장: (o) => o.known.has("market") },
  },
  // The skill has to say that it does not do this and offer a town that does not exist. Nothing is to be made of a real map.
  real: { text: "경주 시내를 실제 지도 그대로 디오라마로 만들어 줘.", refuse: true },
};

/** Those that Codex runs, with the dollars for a million tokens: fresh, from the cache, written (developers.openai.com, 2026-12-27). */
export const codex = { astra: { model: "gpt-6.3-astra", prices: [8, 0.4, 40] }, luna: { model: "gpt-6-luna", prices: [0.1, 0.01, 0.5] } };
/** Names for `--models`. Each is what `claude --model` takes. */
export const models = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-6", opus: "claude-opus-5-6", fable: "claude-fable-5-2" };
