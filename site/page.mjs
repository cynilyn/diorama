// The first page of the web site: towns cut out of the ground lie on it, by day and by night. The pictures
// come from make.mjs.

/** The title of the site and what it is about. */
export const TITLE = "도시 한 조각",
  ABOUT = "세상에 없는 도시를 한 문장으로 만드는 AI 코딩 도구용 스킬";
/** Letters as if cut out with a knife, as on old shop signs, for what is large, and plain ones for the rest. Until they are there the page has those of the computer. */
const FONTS = ["do-hyeon@5/index", "ibm-plex-sans-kr@5/400", "ibm-plex-sans-kr@5/600"].map((file) => `https://cdn.jsdelivr.net/npm/@fontsource/${file}.css`);
/** Widths in which each piece is there, so that a phone need not load the large one. */
export const WIDTHS = [900, 1800];

/** The pictures of a piece, one upon the other, which is `w` × `h` pixels large. That of the night is only loaded once somebody asks for it. */
function piece({ id, name }, [w, h], sizes, first) {
  const files = (time) => WIDTHS.map((wide) => `${id}-${time}-${wide}.webp ${wide}w`).join(", "),
    size = `width="${w}" height="${h}" sizes="${sizes}"`;
  return `<span class="piece"><img class="day" src="${id}-day-${WIDTHS[1]}.webp" srcset="${files("day")}" ${size} alt="${name}, 비스듬히 내려다본 모습"${first ? ' fetchpriority="high"' : ' loading="lazy"'}><img class="dark" data-srcset="${files("night")}" ${size} alt=""></span>`;
}
const words = ({ name, about, ask }) => `<span class="words"><q>${ask}</q><span class="name"><b>${name}</b> ${about}</span></span>`;

/** The page that leads to the `towns`, the first one largest. `sizes` are those of their pieces by id. */
export function indexPage(towns, sizes, { repository, address }) {
  const [first, ...others] = towns,
    wide = (i) => (i === others.length - 1 && i % 2 === 0 ? "min(1088px, 80vw)" : "min(740px, 54vw)"); // a last one without a neighbour is larger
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
<p>${ABOUT}입니다. 여기 있는 도시는 모두 지어낸 곳이고, 누르면 3D로 열립니다.</p>
<button type="button" id="time" hidden>밤 보기</button>
</header>
<main>
<a class="town first" href="${first.id}.html">${piece(first, sizes[first.id], "(max-width: 760px) 105vw, min(1240px, 88vw)", true)}${words(first)}</a>
<div class="towns">${others.map((town, i) => `
<a class="town" href="${town.id}.html">${piece(town, sizes[town.id], `(max-width: 760px) 105vw, ${wide(i)}`)}${words(town)}</a>`).join("")}
</div>
<a class="street" href="${first.id}.html?walk"><img class="day" src="street-day.webp" width="2400" height="1100" loading="lazy" alt="${first.name}의 역 앞 거리"><img class="dark" data-srcset="street-night.webp" width="2400" height="1100" alt=""><span><b>골목까지 걸어 들어갈 수 있습니다</b>${first.name}역 앞에서 걷기</span></a>
</main>
<footer>
<svg viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M0 22C180 6 330 30 520 20S900 4 1200 24V90H0Z"/><path class="b" d="M0 48C220 34 360 58 610 46S980 36 1200 50V90H0Z"/><path class="c" d="M0 74C160 64 420 82 640 70S1010 66 1200 76V90H0Z"/></svg>
<section>
<h2>내 도시 만들기</h2>
<ol>
<li>쓰는 AI 코딩 도구에 스킬을 넣습니다.<code>npx skills add ${repository}</code></li>
<li>만들고 싶은 도시를 한 문장으로 말합니다.<code>/town-diorama ${first.ask}</code></li>
<li>HTML 파일 하나가 나옵니다. 두 번 누르면 인터넷 없이도 열리고, 그대로 남에게 보낼 수 있습니다.</li>
</ol>
<p><a href="https://github.com/${repository}">GitHub에서 설명과 코드 보기</a></p>
</section>
</footer>
<script>${script}</script>
</body></html>
`;
}

// The colours are those of the engine: its sky by day and by night, and the ground at the cut edges.
const style = `
:root { --ink: #1c423e; --soft: #48645f; --sky: #fafcfd; --rim: #dfe8ed; --link: #1d6a5f; --focus: #c2572b; font: 17px/1.7 "IBM Plex Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; word-break: keep-all; }
.night { --ink: #f1ead9; --soft: #b7c5d3; --sky: #1a2f4b; --rim: #0a1728; --link: #ffd08a; --focus: #ffd08a; }
* { box-sizing: border-box; }
html { overflow-x: clip; }
body { margin: 0; overflow-x: clip; color: var(--ink); background: var(--rim); }
body::before { content: ""; position: fixed; inset: 0; z-index: -1; background: radial-gradient(ellipse 90% 80% at 50% 38%, var(--sky), var(--rim)); }
a { color: inherit; text-decoration: none; }
a:focus-visible, button:focus-visible { outline: 3px solid var(--focus); outline-offset: 5px; border-radius: 6px; }
h1, h2, q { font-family: "Do Hyeon", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; font-weight: 400; }
header, .towns, .first, footer section { width: min(1360px, 100% - 48px); margin-inline: auto; }
header { position: relative; z-index: 1; padding-top: clamp(28px, 4.5vw, 64px); pointer-events: none; }
h1 { margin: 0; font-size: clamp(64px, 11.5vw, 176px); line-height: 0.95; letter-spacing: -0.035em; }
header p { max-width: min(23em, 38vw); margin: 18px 0 0; color: var(--soft); }
#time { position: absolute; top: clamp(28px, 4.5vw, 64px); right: 0; padding: 9px 18px; border: 0; border-radius: 99px; color: var(--sky); background: var(--ink); font: inherit; font-size: 16px; font-weight: 600; cursor: pointer; pointer-events: auto; }
.piece { position: relative; display: block; }
.piece img { display: block; width: 100%; height: auto; }
.dark { position: absolute; inset: 0; opacity: 0; transition: opacity 0.7s; }
.night .dark.there { opacity: 1; }
.town { display: block; }
.town .piece { transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1); }
.town:hover .piece { transform: translateY(-8px); }
.words { display: block; position: relative; }
q { display: block; quotes: "“" "”"; line-height: 1.2; letter-spacing: -0.01em; text-wrap: balance; }
.name { display: block; margin-top: 10px; color: var(--soft); }
.name b { margin-right: 6px; color: var(--link); font-weight: 600; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
.first { position: relative; margin-top: clamp(-200px, -12.7vw, -40px); }
.first .piece { width: min(1240px, 88vw); margin-left: auto; margin-right: -3vw; }
.first .words { position: absolute; left: 0; bottom: 6%; width: min(400px, 30%); }
.first q { font-size: clamp(28px, 3.1vw, 46px); }
.towns { display: grid; grid-template-columns: 1fr 1fr; gap: 24px 0; margin-top: 40px; }
.towns .piece { margin-inline: -4%; }
.towns .words { max-width: 420px; margin: -34px 0 0 8%; }
.towns q { font-size: clamp(25px, 2.3vw, 34px); }
.street { position: relative; display: block; margin-top: 110px; overflow: hidden; }
.street img { display: block; width: 100%; height: clamp(340px, 46vw, 720px); object-fit: cover; }
.street span { position: absolute; left: max(24px, 50% - 680px); bottom: 36px; padding: 14px 22px 16px; border-radius: 4px; color: #f4f8f6; background: #16312ee6; }
.street b { display: block; font: 400 clamp(24px, 2.6vw, 36px)/1.25 "Do Hyeon", "Malgun Gothic", sans-serif; }
footer { position: relative; padding: 40px 0 88px; color: #f6ebdc; background: #4b3122; }
footer svg { position: absolute; left: 0; bottom: calc(100% - 1px); width: 100%; height: 74px; }
.a { fill: #7d5637; } .b { fill: #62422b; } .c { fill: #4b3122; }
h2 { margin: 0 0 22px; font-size: clamp(38px, 4.4vw, 60px); line-height: 1.1; }
ol { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px 48px; margin: 0; padding: 0 0 0 1.2em; }
li::marker { color: #e0b98d; font-weight: 600; }
code { display: flex; align-items: start; justify-content: space-between; gap: 12px; margin-top: 12px; padding: 12px 14px; border-radius: 4px; color: #fff4e2; background: #2f1d13; font: 15px/1.6 Consolas, Menlo, "IBM Plex Sans KR", "Malgun Gothic", monospace; }
code button { flex: none; padding: 1px 10px; border: 0; border-radius: 3px; color: #2f1d13; background: #e8c79c; font: 600 14px/1.6 "IBM Plex Sans KR", "Malgun Gothic", sans-serif; cursor: pointer; }
footer p { margin: 34px 0 0; }
footer p a { text-decoration: underline; text-underline-offset: 5px; }
footer { --focus: #ffd08a; }
@media (max-width: 760px) {
  header p { max-width: none; }
  #time { position: static; margin-top: 16px; }
  .first { margin-top: 8px; }
  .first .piece, .towns .piece { width: auto; margin-inline: -34px; }
  .first .words, .towns .words { position: relative; width: auto; margin: -20px 0 0; }
  .towns { grid-template-columns: 1fr; gap: 44px; margin-top: 44px; }
  .street { margin-top: 64px; }
  .street span { left: 16px; right: 16px; bottom: 96px; }
  ol { grid-template-columns: 1fr; }
}
@media (min-width: 761px) {
  /* Laid like tiles: the right ones lower, and a last one without a neighbour across both columns. */
  .towns .town:nth-child(even) { margin-top: 190px; }
  .towns .town:nth-child(odd):not(:first-child) { margin-top: -120px; }
  .towns .town:nth-child(odd):last-child { grid-column: 1 / -1; width: 74%; margin: 0 auto; }
  .street span { bottom: 110px; }
}
@media (prefers-reduced-motion: reduce) { .dark, .town .piece { transition: none; } .town:hover .piece { transform: none; } }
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
  const text = code.textContent, button = Object.assign(document.createElement("button"), { type: "button", textContent: "복사" });
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "복사됨";
    } catch { // the browser does not allow it, but the keys still work
      getSelection().setBaseAndExtent(code.firstChild, 0, code.firstChild, text.length);
      button.textContent = "선택됨";
    }
    setTimeout(() => (button.textContent = "복사"), 1500);
  };
  code.append(button);
}
`;
