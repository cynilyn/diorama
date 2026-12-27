// The words around the town, in Korean and in English. The signs in the town itself are scenery and stay as they are.
// Whose browser is Korean reads Korean, and everybody else English. ?lang=ko or ?lang=en in the address goes before that.

export const LANGUAGES = { ko: "한국어", en: "English" };
/** What the page says, as [Korean, English]. */
export const WORDS = {
  map: ["{title} 3D 지도, {size}. 드래그로 이동, 오른쪽 버튼 드래그나 Shift와 드래그로 회전, 휠이나 두 손가락으로 확대 및 축소. 키보드는 방향키로 회전, 더하기와 빼기로 확대 및 축소, Home으로 복원",
    "3D map of {title}, {size}. Drag to move, drag with the right button or with Shift to turn, scroll or pinch to zoom. On the keyboard, arrow keys turn, plus and minus zoom, and Home resets the view"],
  hint: ["드래그 이동　·　우클릭/Shift+드래그 회전　·　휠 확대", "Drag to move　·　Right-drag or Shift+drag to turn　·　Scroll to zoom"],
  credits: ["가상의 도시　직접 그린 지형과 거리", "An imaginary town, not a real map"],
  loading: ["지도를 불러오는 중", "Loading the town"],
  failed: ["지도를 불러오지 못했어요. 새로고침해 주세요.", "The town could not be loaded. Please reload the page."],
  noGraphics: ["3D 화면을 열 수 없어요. 브라우저의 그래픽 가속을 켜고 새로고침해 주세요.", "3D graphics are not available. Turn on graphics acceleration in your browser and reload the page."],
  // The buttons
  motion: ["도시 움직임", "Moving town"],
  pause: ["일시 정지", "Pause"],
  play: ["재생", "Play"],
  lens: ["미니어처 초점 효과", "Miniature effect"],
  lensOn: ["미니어처 효과 켜기", "Turn on the miniature effect"],
  lensOff: ["미니어처 효과 끄기", "Turn off the miniature effect"],
  weather: ["환경", "Weather"],
  climate: ["환경", "Weather, season and time"],
  nightLights: ["야간 조명", "Night lights"],
  night: ["밤", "Night"],
  day: ["낮", "Day"],
  toNight: ["밤으로 전환", "Switch to night"],
  toDay: ["낮으로 전환", "Switch to day"],
  reset: ["시점 복원", "Reset the view"],
  markers: ["지명 표시", "Show place names"],
  landmark: ["명소 보기", "Places to see"],
  walk: ["산책", "Walk"],
  walkDown: ["거리로 내려가 걷기", "Walk through the streets"],
  north: ["북쪽 정렬", "Turn to the north"],
  minus: ["축소", "Zoom out"],
  plus: ["확대", "Zoom in"],
  places: ["명소로 이동", "Go to a place"],
  // Season, weather and hour
  settings: ["환경 설정", "Weather, season and time"],
  time: ["시간", "Time"],
  hour: ["시각", "Time of day"],
  auto: ["자동 흐름", "Auto"],
  autoTold: ["4분 동안 하루가 흐릅니다", "A day passes in 4 minutes"],
  season: ["계절", "Season"],
  spring: ["봄", "Spring"],
  summer: ["여름", "Summer"],
  autumn: ["가을", "Autumn"],
  winter: ["겨울", "Winter"],
  sky: ["날씨", "Weather"],
  clear: ["맑음", "Clear"],
  cloudy: ["흐림", "Cloudy"],
  rain: ["비", "Rain"],
  snow: ["눈", "Snow"],
  dawn: ["새벽", "Dawn"],
  morning: ["아침", "Morning"],
  noon: ["한낮", "Midday"],
  afternoon: ["오후", "Afternoon"],
  dusk: ["해 질 녘", "Dusk"],
  language: ["언어 · Language", "Language"],
  // Walks
  walkView: ["거리 산책. W A S D나 위아래 방향키로 걷기, 좌우 방향키나 드래그로 둘러보기, Shift로 빨리 걷기, Escape로 끝내기",
    "A walk through the streets. W A S D or the up and down arrow keys walk, the left and right arrow keys or dragging look around, Shift walks faster, Escape ends the walk"],
  walkExit: ["산책 끝내기", "End the walk"],
  walkKeys: ["WASD·방향키 걷기　·　드래그 둘러보기　·　Shift 빨리", "WASD or arrow keys to walk　·　Drag to look around　·　Shift to go faster"],
  walkTouch: ["왼쪽 패드로 걷기　·　화면을 밀어 둘러보기", "Left pad to walk　·　Swipe to look around"],
  near: ["{place} 근처", "Near: {place}"],
  noStreet: ["근처에서 걸을 수 있는 길을 찾지 못했어요.", "There is no street to walk on nearby."],
};

/** The language of a page with this address in a browser that prefers the languages `preferred`. */
export function languageOf(search = "", preferred = []) {
  const asked = new URLSearchParams(search).get("lang")?.toLowerCase().split("-")[0];
  if (Object.hasOwn(LANGUAGES, asked ?? "")) return asked;
  return /^ko\b/i.test(preferred[0] ?? "") ? "ko" : "en";
}

let language = languageOf(globalThis.location?.search, globalThis.navigator?.languages);
const listeners = [];
export const languageNow = () => language;
/** A pair of [Korean, English] in the language of the page. */
export const either = ([korean, english]) => (language === "ko" ? korean : english);
/** A text of WORDS, with what belongs in its braces. */
export const say = (key, more = {}) => either(WORDS[key]).replaceAll(/\{(\w+)\}/g, (_, name) => more[name]);

// An element says which text is its own, its name for a screen reader or its hint, so that it can be written anew.
const KINDS = {
  say: (node, text) => (node.textContent = text),
  name: (node, text) => node.setAttribute("aria-label", text),
  tip: (node, text) => (node.title = text),
};
/** The attributes of an element in markup, as in `<b${says({ say: "night" })}></b>`. writeWords() fills them in. */
export const says = (keys) => Object.entries(keys).map(([kind, key]) => ` data-${kind}="${key}"`).join("");
/** Gives an element other texts, by kind as for says(). */
export function tell(node, keys) {
  for (const [kind, key] of Object.entries(keys)) {
    node.dataset[kind] = key;
    KINDS[kind](node, say(key));
  }
}
/** Writes all texts that the elements in `root` ask for. */
export function writeWords(root) {
  for (const [kind, write] of Object.entries(KINDS))
    for (const node of root.querySelectorAll(`[data-${kind}]`)) write(node, say(node.dataset[kind]));
}
/** Calls `write` now and whenever the language changes, for texts that are put together. */
export function inWords(write) {
  listeners.push(write);
  write();
}
/** Changes the language of the page. */
export function speak(next) {
  language = next;
  document.documentElement.lang = next;
  writeWords(document);
  for (const write of listeners) write();
}
