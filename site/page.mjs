// The first page of the web site: the example towns, and how to make one. The pictures come from make.mjs.
// It is kept plain: one flat ground, ordinary links, and nothing that moves by itself. The towns are what there is to see.

/** What the page says, by its language. `own` is the name of that language, and `file` where the page lies. */
export const TEXTS = {
  ko: {
    own: "한국어", file: "index.html", query: "", title: "도시 디오라마", about: "한 문장으로 작은 3D 도시를 만드는 Claude Code·Codex용 스킬",
    intro: (about) => `${about}입니다. 이미지 생성 모델은 쓰지 않습니다. AI가 산, 강, 큰길의 좌표를 정하면 코드가 골목과 집을 채워 그립니다. 3D라서 돌려 보고, 골목을 걷고, 어색한 곳만 고칠 수 있습니다.`,
    open: (megabytes) => `도시를 누르면 3D로 열립니다(${megabytes}MB쯤). 느린 휴대폰에서는 도시가 보이기까지 8초쯤, 다 그려지는 데 20초 넘게 걸릴 수 있습니다.`,
    walk: (name) => `${name}역 앞에서 걷기`, seen: (name) => `${name}, 비스듬히 내려다본 모습`,
    make: "직접 만들려면", install: "Claude Code나 Codex에 스킬을 넣습니다. Node 22.20 이상과 Chrome 또는 Edge가 있어야 합니다.",
    write: "만들고 싶은 곳을 적습니다. Codex에서는 <kbd>/</kbd> 대신 <kbd>$</kbd>를 씁니다.",
    cost: "Sonnet 5.6으로 4~5분 걸렸고, API 요금으로 치면 도시 하나에 0.6달러쯤이었습니다. HTML 파일 하나가 나오고 인터넷 없이도 열립니다.",
    know: "알아 둘 것", limits: [
      "휴대폰에서는 도시가 멈춘 채로 열립니다. 재생 단추를 누르면 차와 사람이 움직입니다.",
      "실제 장소는 만들지 못합니다. 이 페이지의 도시도 모두 지어낸 곳입니다.",
      "위의 도시는 여러 번 고친 예제입니다. 처음 나온 결과에는 어색한 곳이 있을 수 있습니다. 그 자리를 화면에 띄우고 주소를 붙여 넣어 고쳐 달라고 하면 됩니다.",
    ],
    code: "GitHub에서 코드와 설명 보기", license: "MIT 라이선스", readme: "",
    script: { night: "밤 보기", day: "낮 보기", command: "설치 명령", request: "부탁 예문", copy: "복사", copied: "복사됨", selected: "선택됨" },
  },
  en: {
    own: "English", file: "en.html", query: "?lang=en", title: "Town Diorama", about: "A skill for Claude Code and Codex that makes a small 3D town from one sentence",
    intro: (about) => `${about}. It does not use an image generation model. The AI picks the coordinates of the mountains, rivers and main roads, then code fills in the alleys and houses and draws everything. The town is real 3D, so you can turn it around, walk down its streets, and have only the spots that look wrong fixed.`,
    open: (megabytes) => `Click a town to open it in 3D (about ${megabytes} MB). On a slow phone it can take about 8 seconds until you see the town, and more than 20 until all of it is drawn.`,
    walk: (name) => `Walk from ${name} station`, seen: (name) => `${name}, seen from above at an angle`,
    make: "Make your own", install: "Add the skill to Claude Code or Codex. You need Node 22.20 or later, and Chrome or Edge.",
    write: "Describe the place you want. In Codex, type <kbd>$</kbd> instead of <kbd>/</kbd>.",
    cost: "With Sonnet 5.6 a town took 4 to 5 minutes and about $0.60 at API prices. You get one HTML file, which also opens offline.",
    know: "Good to know", limits: [
      "On a phone a town opens paused. Press the play button to get cars and people moving.",
      "It cannot make real places. The towns on this page are all invented too.",
      "The towns above are examples that were corrected many times. A first result may have spots that look wrong. Move the view there, paste the address into the chat and ask for a fix.",
    ],
    code: "Code and instructions on GitHub", license: "MIT license", readme: "/blob/main/README.en.md",
    script: { night: "Show night", day: "Show day", command: "install command", request: "example request", copy: "Copy", copied: "Copied", selected: "Selected" },
  },
};
/** Letters as if cut out with a knife, as on old shop signs, for the title, and plain ones for the rest. Until they are there the page has those of the computer. */
const FONTS = ["do-hyeon@5/index", "ibm-plex-sans-kr@5/400", "ibm-plex-sans-kr@5/600"].map((file) => `https://cdn.jsdelivr.net/npm/@fontsource/${file}.css`);
/** Widths in which each piece is there, so that a phone need not load the large one. */
export const WIDTHS = [900, 1300, 1800];

/** The pictures of a piece, one upon the other, which is `w` × `h` pixels large. That of the night is only loaded once somebody asks for it. */
function piece({ id, name }, [w, h], sizes, seen, first) {
  const files = (time) => WIDTHS.map((wide) => `${id}-${time}-${wide}.webp ${wide}w`).join(", "),
    size = `width="${w}" height="${h}" sizes="${sizes}"`;
  return `<span class="piece"><img class="day" src="${id}-day-${WIDTHS.at(-1)}.webp" srcset="${files("day")}" ${size} alt="${seen(name)}"${first ? ' fetchpriority="high"' : ' loading="lazy"'}><img class="dark" data-srcset="${files("night")}" ${size} alt=""></span>`;
}
const words = ({ name, about }) => `<span class="words"><b>${name}</b> ${about}</span>`;

/** The page that leads to the `towns` in one of the languages of TEXTS, the first one largest. `sizes` are those of their pieces by id, and `ask` an example of a request by language. */
export function indexPage(towns, sizes, { repository, address, ask, megabytes }, language = "ko") {
  const text = TEXTS[language],
    named = towns.map((town) => ({ ...town, ...town[language] })),
    [first, ...others] = named,
    href = (id) => `${id}.html${text.query}`,
    at = ({ file }) => (file === "index.html" ? address : address + file),
    // Each language in its own words, for whoever cannot read the other.
    languages = Object.entries(TEXTS).map(([id, { own, file }]) => (id === language ? `<b>${own}</b>` : `<a href="${file === "index.html" ? "./" : file}" lang="${id}" hreflang="${id}">${own}</a>`)).join(" | ");
  return `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${text.title}</title>
<meta name="description" content="${text.about}">
<meta name="color-scheme" content="light dark">
${Object.entries(TEXTS).map(([id, one]) => `<link rel="alternate" hreflang="${id}" href="${at(one)}">`).join("\n")}
<meta property="og:url" content="${at(text)}">
<meta property="og:title" content="${text.title}">
<meta property="og:description" content="${text.about}">
<meta property="og:image" content="${address}${first.id}.jpg">
<meta name="twitter:card" content="summary_large_image">
${FONTS.map((address) => `<link rel="stylesheet" href="${address}" media="print" onload="this.media='all'">`).join("\n")}
<noscript>${FONTS.map((address) => `<link rel="stylesheet" href="${address}">`).join("")}</noscript>
<style>${style}</style></head><body>
<header>
<p class="languages">${languages}</p>
<h1>${text.title}</h1>
<p>${text.intro(text.about)}</p>
<p>${text.open(megabytes)}</p>
<button type="button" id="time" hidden>${text.script.night}</button>
</header>
<main>
<a class="town first" href="${href(first.id)}">${piece(first, sizes[first.id], "(max-width: 760px) 105vw, min(1160px, 92vw)", text.seen, true)}${words(first)}</a>
<p><a href="${href(first.id)}${text.query ? "&" : "?"}walk">${text.walk(first.name)}</a></p>
<div class="towns">${others.map((town) => `
<a class="town" href="${href(town.id)}">${piece(town, sizes[town.id], "(max-width: 760px) 105vw, min(570px, 46vw)", text.seen)}${words(town)}</a>`).join("")}
</div>
</main>
<section>
<h2>${text.make}</h2>
<p>${text.install}</p>
<code data-what="${text.script.command}">npx skills add ${repository}</code>
<p>${text.write}</p>
<code data-what="${text.script.request}">/town-diorama ${ask[language]}</code>
<p>${text.cost}</p>
<h2>${text.know}</h2>
<ul>
${text.limits.map((one) => `<li>${one}</li>`).join("\n")}
</ul>
<p><a href="https://github.com/${repository}${text.readme}">${text.code}</a> (${text.license})</p>
</section>
<script>${script(text.script)}</script>
</body></html>
`;
}

// White by day, and by night the sky of the engine.
const style = `
:root { --ink: #161a19; --soft: #555e5c; --ground: #fff; --box: #f0f2f3; --link: #0b57b7; font: 17px/1.7 "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; word-break: keep-all; }
.night { --ink: #edf0f3; --soft: #aab6c3; --ground: #14253b; --box: #0d1a2b; --link: #9cc7ff; }
* { box-sizing: border-box; }
html { overflow-x: clip; }
body { margin: 0; padding-bottom: 72px; overflow-x: clip; color: var(--ink); background: var(--ground); }
header, main, section { width: min(1160px, 100% - 40px); margin-inline: auto; }
a { color: var(--link); text-underline-offset: 3px; }
a:focus-visible, button:focus-visible { outline: 3px solid var(--link); outline-offset: 3px; }
header { position: relative; z-index: 1; padding-top: 40px; pointer-events: none; }
header p, #time { pointer-events: auto; }
h1 { margin: 0 0 12px; font: 400 56px/1.1 "Do Hyeon", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; }
.languages { margin-bottom: 16px; font-size: 15px; }
h2 { margin: 48px 0 8px; font-size: 22px; line-height: 1.4; }
p, ul { max-width: 38em; margin: 0 0 12px; }
ul { padding-left: 1.2em; }
li { margin-bottom: 6px; }
button { padding: 3px 12px; border: 1px solid currentColor; border-radius: 4px; color: inherit; background: none; font: inherit; font-size: 15px; cursor: pointer; }
.piece { position: relative; display: block; }
.piece img { display: block; width: 100%; height: auto; }
.piece .dark { position: absolute; inset: 0; visibility: hidden; }
.night .dark.there { visibility: visible; }
.town { display: block; text-decoration: none; }
.words { display: block; color: var(--soft); }
.town .words { margin-top: -10px; }
.words b { margin-right: 4px; color: var(--link); font-weight: 600; text-decoration: underline; }
.towns { display: grid; grid-template-columns: 1fr 1fr; align-items: end; gap: 40px 20px; margin: 40px 0 72px; }
code { display: flex; align-items: start; justify-content: space-between; gap: 12px; max-width: 646px; margin: 0 0 20px; padding: 10px 12px; border-radius: 4px; background: var(--box); font: 15px/1.7 Consolas, Menlo, "IBM Plex Sans KR", "Malgun Gothic", monospace; }
code button { flex: none; padding: 0 10px; font: 14px/1.7 "IBM Plex Sans KR", "Malgun Gothic", sans-serif; }
#time { position: absolute; top: 40px; right: 0; }
kbd { font: inherit; font-weight: 600; }
@media (min-width: 1200px) { .first { margin-top: -70px; } } /* its corner beside the words is empty */
@media (max-width: 760px) {
  header { padding-top: 24px; }
  h1 { font-size: min(44px, 11vw); }
  #time { top: 20px; }
  .town .piece { margin-inline: -24px; }
  .towns { grid-template-columns: 1fr; gap: 36px; margin: 36px 0 56px; }
}
`;

// Without it the page is that of the day, and has no buttons.
const script = (words) => `
const words = ${JSON.stringify(words)};
const time = document.getElementById("time"), dark = document.querySelectorAll(".dark");
function turn(night) {
  document.body.classList.toggle("night", night);
  time.textContent = night ? words.day : words.night;
  for (const img of dark) if (!img.srcset) {
    img.loading = "lazy";
    img.onload = () => img.classList.add("there");
    img.srcset = img.dataset.srcset;
  }
}
time.hidden = false;
time.onclick = () => turn(!document.body.classList.contains("night"));
if (matchMedia("(prefers-color-scheme: dark)").matches) turn(true);
if (navigator.clipboard) for (const code of document.querySelectorAll("code")) {
  const text = code.textContent, button = Object.assign(document.createElement("button"), { type: "button" }),
    tell = (word) => { button.textContent = word; button.ariaLabel = code.dataset.what + " " + word; };
  tell(words.copy);
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      tell(words.copied);
    } catch { // the browser does not allow it, but the keys still work
      getSelection().setBaseAndExtent(code.firstChild, 0, code.firstChild, text.length);
      tell(words.selected);
    }
    setTimeout(() => tell(words.copy), 1500);
  };
  code.append(button);
}
`;
