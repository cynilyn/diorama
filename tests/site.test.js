// The web site leads to the example towns under the names that they have.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { englishNames } from "#maker/english-names.mjs";
import { ADDRESS, allow, ASK, filesOf, linked, REPOSITORY, TOWNS } from "../site/make.mjs";
import { indexPage, TEXTS, WIDTHS } from "../site/page.mjs";

test("the site shows every example once, by its name and its size", async () => {
  assert.deepEqual(TOWNS.map(({ id }) => id).sort(), readdirSync(new URL("../skills/town-diorama/examples/", import.meta.url)).sort());
  for (const { id, name, about, en } of TOWNS) {
    const { plan } = await import(`../skills/town-diorama/examples/${id}/plan.mjs`);
    assert.equal(name, plan.title);
    assert.equal(Number.parseInt(about), plan.size, id);
    assert.deepEqual([en.name, Number.parseInt(en.about)], [englishNames(plan).title, plan.size], id);
  }
});

const sizes = Object.fromEntries(TOWNS.map(({ id }, i) => [id, [1800, 1200 + i]])),
  [page, english] = ["ko", "en"].map((language) => indexPage(TOWNS, sizes, { repository: REPOSITORY, address: ADDRESS, ask: ASK, megabytes: "1.8" }, language));
test("its first page has a link and pictures for each of them, and the readme tells the same name and command", () => {
  for (const [i, { id }] of TOWNS.entries()) {
    assert.ok(page.includes(`href="${id}.html"`) && page.includes(`<img class="day" src="${id}-day-${WIDTHS.at(-1)}.webp"`), id);
    for (const time of ["day", "night"]) for (const wide of WIDTHS) assert.equal(page.split(`${id}-${time}-${wide}.webp ${wide}w`).length, 2, `${id} by ${time}`);
    // The place of a picture is kept free until it is there.
    assert.equal(page.split(`width="1800" height="${1200 + i}"`).length, 3, id);
  }
  // All that make.mjs has to write, and nothing else.
  const [{ id: first }] = TOWNS;
  assert.deepEqual(filesOf(page).sort(), ["en.html", `${first}.jpg`, ...TOWNS.flatMap(({ id }) => [`${id}.html`, ...["day", "night"].flatMap((time) => WIDTHS.map((wide) => `${id}-${time}-${wide}.webp`))])].sort());
  assert.ok(page.includes(`href="${first}.html?walk"`), "one of them leads into a street");
  // Whoever does not see a picture is told what it is, and only once.
  for (const [, more] of page.matchAll(/<img class="day"([^>]*)>/g)) assert.match(more, / alt="[^"]{5,}"/);
  for (const [, more] of page.matchAll(/<img class="dark"([^>]*)>/g)) assert.match(more, / alt=""/);
  // Without a script there is no button that does nothing. Letters from elsewhere do not hold up the page, and come without a script as well.
  assert.match(page, / id="time" hidden>/);
  assert.match(page, /<noscript><link rel="stylesheet" href="https:[^"]+">/);
  for (const [link] of page.split("<noscript>")[0].matchAll(/<link rel="stylesheet"[^>]*>/g)) assert.match(link, / media="print" onload="this\.media='all'"/);
  // Without a script, and until somebody asks for it, nothing of the night is loaded.
  assert.ok(!/\ssrc(set)?="[^"]*night/.test(page));
  assert.ok(!/undefined|NaN|\[object/.test(page));
  assert.ok(readFileSync(new URL("../README.md", import.meta.url), "utf8").startsWith(`# ${TEXTS.ko.title}\n`));
  const command = `npx skills add ${REPOSITORY}`,
    readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const one of [command, `/town-diorama ${ASK.ko}`]) assert.ok(page.includes(`">${one}</code>`) && readme.includes(one), one);
  // What it needs and what it costs, too.
  for (const one of ["Node 22.20 이상", "1.8MB쯤", "4~5분", "0.6", "20초 넘게"]) assert.ok(page.includes(one) && readme.includes(one), one);
  assert.ok(readme.includes(`](${ADDRESS})`) && readme.includes(`](${ADDRESS}${TOWNS[0].id}.jpg)`));
});

test("the English page is the same one in English, and leads on in English", () => {
  const readme = readFileSync(new URL("../README.en.md", import.meta.url), "utf8"),
    tags = (html) => [...html.split("<script>")[0].matchAll(/<(\w+)/g)].map(([, tag]) => tag);
  assert.deepEqual(tags(english).sort(), tags(page).sort());
  assert.deepEqual(Object.keys(TEXTS.en), Object.keys(TEXTS.ko));
  assert.ok(!/[가-힣]/.test(english.replace(`>${TEXTS.ko.own}</a>`, "")), "only the way to the other page is in Korean");
  assert.match(english, /^<!doctype html>\n<html lang="en">/);
  assert.ok(english.includes('href="./" lang="ko"') && page.includes('href="en.html" lang="en"'));
  for (const { id } of TOWNS) assert.ok(english.includes(`href="${id}.html?lang=en"`), id);
  assert.ok(english.includes(`href="${TOWNS[0].id}.html?lang=en&walk"`));
  assert.ok(english.includes(`<meta property="og:url" content="${ADDRESS}en.html">`) && page.includes(`<meta property="og:url" content="${ADDRESS}">`));
  assert.ok(!/undefined|NaN|\[object/.test(english));
  assert.ok(readme.startsWith(`# ${TEXTS.en.title}\n`) && readme.includes(`](${ADDRESS}en.html)`));
  for (const one of [`npx skills add ${REPOSITORY}`, `/town-diorama ${ASK.en}`]) assert.ok(english.includes(`">${one}</code>`) && readme.includes(one), one);
  assert.deepEqual(filesOf(english).filter((file) => file !== "en.html").sort(), filesOf(page).filter((file) => file !== "en.html").sort());
});

test("both readmes lead to the same towns, and tell the same command, models and costs", () => {
  const [korean, english] = ["README.md", "README.en.md"].map((file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")),
    links = (text) => [...text.matchAll(/\]\((?!README)([^)]+)\)/g)].map(([, link]) => link).filter((link) => !link.startsWith("#") && !link.endsWith("hong-kong.md")).sort(),
    // The rows of the models: the name, the minutes and the dollars, without the zeros that only one of them writes.
    costs = (text) => [...text.matchAll(/^\| ((?:Sonnet|Opus|Fable|Haiku|GPT)[^|]*)\|([^|]*)\|([^|]*)\|/gm)].map(([, name, ...rest]) => [name, ...rest.join(" ").match(/\d+(\.\d+)?/g).map(Number)]);
  // The English one leads to English pages.
  assert.deepEqual(links(english).map((link) => link.replace(/(\/en\.html|\?lang=en)$/, (end) => (end[0] === "/" ? "/" : ""))).sort(), links(korean));
  assert.ok(costs(korean).length > 3);
  assert.deepEqual(costs(english), costs(korean));
  for (const text of [korean, english]) for (const one of [`npx skills add ${REPOSITORY}`, "22.20", ...TOWNS.map(({ id }) => `](${ADDRESS}${id}.jpg)`)]) assert.ok(text.includes(one), one);
  assert.ok(korean.includes("](README.en.md)") && english.includes("](README.md)"));
});

test("the button turns the page to the night and back, and loads the pictures of the night once", async () => {
  const [, script] = page.match(/<script>([^]*)<\/script>/),
    run = (dark, clipboard) => {
      const state = { night: false, selected: null },
        time = { hidden: true },
        code = () => ({ textContent: "npx", dataset: { what: "설치 명령" }, firstChild: {}, append(button) { this.button = button; } }),
        pictures = [1, 2].map((n) => ({
          dataset: { srcset: `${n}.webp` }, loaded: [], shown: [], classList: { add: (name) => pictures[n - 1].shown.push(name) },
          get srcset() { return this.loaded.at(-1) ?? ""; }, set srcset(files) { this.loaded.push(files); },
        })),
        found = { ".dark": pictures, code: [code()] };
      const document = {
        getElementById: (id) => ({ time })[id], createElement: () => ({}), querySelectorAll: (what) => found[what],
        body: { classList: { toggle: (name, on) => (state[name] = on), contains: (name) => state[name] } },
      };
      new Function("document", "matchMedia", "navigator", "getSelection", "setTimeout", script)(document, () => ({ matches: dark }), { clipboard }, () => ({ setBaseAndExtent: (...all) => (state.selected = all) }), () => {});
      return { state, time, pictures, code: found.code[0] };
    };
  const { state, time, pictures } = run(false);
  assert.ok(!time.hidden && !state.night && pictures.every(({ loaded }) => !loaded.length));
  time.onclick();
  assert.ok(state.night && time.textContent === "낮 보기");
  for (const picture of pictures) picture.onload();
  assert.deepEqual(pictures.map(({ shown }) => shown), [["there"], ["there"]]);
  time.onclick();
  assert.ok(!state.night && time.textContent === "밤 보기");
  time.onclick();
  assert.deepEqual(pictures.map(({ loaded }) => loaded), [["1.webp"], ["2.webp"]], "once");
  // The names are those that the style knows.
  assert.match(page, /\.night \.dark\.there \{ visibility: visible; \}/);
  assert.ok(run(true).state.night, "it begins with the night where the computer is dark");
  // A command is copied, or selected where the browser does not allow that.
  let copied;
  const { code } = run(false, { writeText: async (text) => (copied = text) });
  await code.button.onclick();
  assert.deepEqual([copied, code.button.textContent, code.button.ariaLabel], ["npx", "복사됨", "설치 명령 복사됨"]);
  const refused = run(false, { writeText: async () => { throw new Error(); } });
  await refused.code.button.onclick();
  assert.ok(refused.state.selected[3] === 3 && refused.code.button.textContent === "선택됨");
});

test("a link to a town shows a picture of it", () => {
  const head = '<head>\n<meta property="og:title" content="노을포">\n</head>',
    [first] = TOWNS,
    made = linked(head, first.id);
  assert.ok(made.includes(`<meta property="og:image" content="${ADDRESS}${first.id}.jpg">`) && made.includes(`content="${ADDRESS}${first.id}.html"`));
  assert.equal(made.replace(/<meta (property="og:(image|url)"|name="twitter:card")[^>]*>\n/g, ""), head);
  assert.throws(() => linked("<head></head>", first.id), /noeulpo/);
});

test("the site is published to its own repository only, by a hidden address, and as people get it", () => {
  // Written in parts, as clean.test.js takes a whole one for the address of a person.
  const user = (name, host) => [name, host].join("@"),
    github = user("git", "github.com"),
    hidden = user("1+a", "users.noreply.github.com"),
    sound = { origin: `https://github.com/${REPOSITORY}.git`, emails: [hidden, hidden], changed: "", shown: true };
  for (const origin of [sound.origin, `https://github.com/${REPOSITORY}`, `${github}:${REPOSITORY}.git`, `ssh://${github}/${REPOSITORY}.git`]) assert.doesNotThrow(() => allow({ ...sound, origin }), origin);
  for (const origin of [`https://github.com/not${REPOSITORY}.git`, `https://gitlab.com/${REPOSITORY}.git`, `https://github.com/${REPOSITORY}-other`, `https://example.com/github.com/${REPOSITORY}`]) assert.throws(() => allow({ ...sound, origin }), /^Error: origin is/, origin);
  for (const emails of [[user("a", "example.com"), hidden], [hidden, user("a", "example.com")]]) assert.throws(() => allow({ ...sound, emails }), /address/);
  assert.throws(() => allow({ ...sound, changed: " M README.md" }), /not committed/);
  assert.throws(() => allow({ ...sound, shown: false }), /not on main of origin/);
});
