// The first page of the web site: the example towns, and how to make one. The pictures come from make.mjs.
// It is kept plain: one flat ground, ordinary links, and nothing that moves by itself. The towns are what there is to see.

/** The title of the site and what it is about. */
export const TITLE = "도시 한 조각",
  ABOUT = "한 문장으로 작은 3D 도시를 만드는 Claude Code·Codex용 스킬";
/** Letters as if cut out with a knife, as on old shop signs, for the title, and plain ones for the rest. Until they are there the page has those of the computer. */
const FONTS = ["do-hyeon@5/index", "ibm-plex-sans-kr@5/400", "ibm-plex-sans-kr@5/600"].map((file) => `https://cdn.jsdelivr.net/npm/@fontsource/${file}.css`);
/** Widths in which each piece is there, so that a phone need not load the large one. */
export const WIDTHS = [900, 1300, 1800];
/** The same for the street. */
export const STREET = [1200, 2400];

const filesFor = (id, time, widths) => widths.map((wide) => `${id}-${time}-${wide}.webp ${wide}w`).join(", ");
/** The pictures of a piece, one upon the other, which is `w` × `h` pixels large. That of the night is only loaded once somebody asks for it. */
function piece({ id, name }, [w, h], sizes, first) {
  const files = (time) => filesFor(id, time, WIDTHS),
    size = `width="${w}" height="${h}" sizes="${sizes}"`;
  return `<span class="piece"><img class="day" src="${id}-day-${WIDTHS.at(-1)}.webp" srcset="${files("day")}" ${size} alt="${name}, 비스듬히 내려다본 모습"${first ? ' fetchpriority="high"' : ' loading="lazy"'}><img class="dark" data-srcset="${files("night")}" ${size} alt=""></span>`;
}
const words = ({ name, about }) => `<span class="words"><b>${name}</b> ${about}</span>`;

/** The page that leads to the `towns`, the first one largest. `sizes` are those of their pieces by id. */
export function indexPage(towns, sizes, { repository, address, ask, megabytes }) {
  const [first, ...others] = towns,
    size = `width="${STREET.at(-1)}" height="1100" sizes="min(1160px, 100vw - 40px)"`;
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="${ABOUT}">
<meta name="color-scheme" content="light dark">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${ABOUT}">
<meta property="og:image" content="${address}${first.id}.jpg">
<meta name="twitter:card" content="summary_large_image">
${FONTS.map((address) => `<link rel="stylesheet" href="${address}" media="print" onload="this.media='all'">`).join("\n")}
<noscript>${FONTS.map((address) => `<link rel="stylesheet" href="${address}">`).join("")}</noscript>
<style>${style}</style></head><body>
<header>
<h1>${TITLE}</h1>
<p>${ABOUT}입니다. 이미지 생성 모델은 쓰지 않습니다. AI가 산, 강, 큰길의 좌표를 정하면 코드가 골목과 집을 채워 그립니다. 3D라서 돌려 보고, 골목을 걷고, 어색한 곳만 고칠 수 있습니다.</p>
<p>도시를 누르면 3D로 열립니다(${megabytes}MB쯤). 느린 휴대폰에서는 20초 넘게 걸릴 수 있습니다.</p>
<button type="button" id="time" hidden>밤 보기</button>
</header>
<main>
<a class="town first" href="${first.id}.html">${piece(first, sizes[first.id], "(max-width: 760px) 105vw, min(1160px, 92vw)", true)}${words(first)}</a>
<div class="towns">${others.map((town) => `
<a class="town" href="${town.id}.html">${piece(town, sizes[town.id], "(max-width: 760px) 105vw, min(570px, 46vw)")}${words(town)}</a>`).join("")}
</div>
<a class="street" href="${first.id}.html?walk"><span class="piece"><img class="day" src="street-day-${STREET.at(-1)}.webp" srcset="${filesFor("street", "day", STREET)}" ${size} loading="lazy" alt="${first.name}의 역 앞 거리"><img class="dark" data-srcset="${filesFor("street", "night", STREET)}" ${size} alt=""></span><span class="words"><b>${first.name}역 앞에서 걷기</b></span></a>
</main>
<section>
<h2>직접 만들려면</h2>
<p>Claude Code나 Codex에 스킬을 넣습니다. Node 22.20 이상과 Chrome 또는 Edge가 있어야 합니다.</p>
<code data-what="설치 명령">npx skills add ${repository}</code>
<p>만들고 싶은 곳을 적습니다. Codex에서는 <kbd>/</kbd> 대신 <kbd>$</kbd>를 씁니다.</p>
<code data-what="부탁 예문">/town-diorama ${ask}</code>
<p>Sonnet 5.6으로 4~5분 걸렸고, API 요금으로 치면 도시 하나에 0.6달러쯤이었습니다. HTML 파일 하나가 나오고 인터넷 없이도 열립니다.</p>
<h2>알아 둘 것</h2>
<ul>
<li>휴대폰에서는 도시가 멈춘 채로 열립니다. 재생 단추를 누르면 차와 사람이 움직입니다.</li>
<li>실제 장소는 만들지 못합니다. 이 페이지의 도시도 모두 지어낸 곳입니다.</li>
<li>위의 도시는 여러 번 고친 예제입니다. 처음 나온 결과에는 어색한 곳이 있을 수 있습니다. 그 자리를 화면에 띄우고 주소를 붙여 넣어 고쳐 달라고 하면 됩니다.</li>
</ul>
<p><a href="https://github.com/${repository}">GitHub에서 코드와 설명 보기</a> (MIT 라이선스)</p>
</section>
<script>${script}</script>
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
h2 { margin: 48px 0 8px; font-size: 22px; line-height: 1.4; }
p, ul { max-width: 38em; margin: 0 0 12px; }
ul { padding-left: 1.2em; }
li { margin-bottom: 6px; }
button { padding: 3px 12px; border: 1px solid currentColor; border-radius: 4px; color: inherit; background: none; font: inherit; font-size: 15px; cursor: pointer; }
.piece { position: relative; display: block; }
.piece img { display: block; width: 100%; height: auto; }
.piece .dark { position: absolute; inset: 0; visibility: hidden; }
.night .dark.there { visibility: visible; }
.town, .street { display: block; text-decoration: none; }
.words { display: block; color: var(--soft); }
.town .words { margin-top: -10px; }
.words b { margin-right: 4px; color: var(--link); font-weight: 600; text-decoration: underline; }
.towns { display: grid; grid-template-columns: 1fr 1fr; align-items: end; gap: 40px 20px; margin: 40px 0 72px; }
.street .words { margin-top: 8px; }
code { display: flex; align-items: start; justify-content: space-between; gap: 12px; max-width: 646px; margin: 0 0 20px; padding: 10px 12px; border-radius: 4px; background: var(--box); font: 15px/1.7 Consolas, Menlo, "IBM Plex Sans KR", "Malgun Gothic", monospace; }
code button { flex: none; padding: 0 10px; font: 14px/1.7 "IBM Plex Sans KR", "Malgun Gothic", sans-serif; }
#time { position: absolute; top: 48px; right: 0; }
kbd { font: inherit; font-weight: 600; }
@media (min-width: 1200px) { .first { margin-top: -70px; } } /* its corner beside the words is empty */
@media (max-width: 760px) {
  header { padding-top: 24px; }
  h1 { font-size: min(44px, 11vw); }
  #time { top: 31px; }
  .town .piece { margin-inline: -24px; }
  .towns { grid-template-columns: 1fr; gap: 36px; margin: 36px 0 56px; }
}
`;

// Without it the page is that of the day, and has no buttons.
const script = `
const time = document.getElementById("time"), dark = document.querySelectorAll(".dark");
function turn(night) {
  document.body.classList.toggle("night", night);
  time.textContent = night ? "낮 보기" : "밤 보기";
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
  tell("복사");
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      tell("복사됨");
    } catch { // the browser does not allow it, but the keys still work
      getSelection().setBaseAndExtent(code.firstChild, 0, code.firstChild, text.length);
      tell("선택됨");
    }
    setTimeout(() => tell("복사"), 1500);
  };
  code.append(button);
}
`;
