# Town Diorama

[한국어](README.md)

A skill for Claude Code and Codex that makes a small 3D town from one sentence. The result is a single HTML file. It does not use an image generation model. The AI picks the coordinates of the mountains, rivers and main roads, then code fills in the alleys and houses and draws everything with Three.js. The town is real 3D, so you can turn it around and walk down its streets. If something looks wrong, you can have that spot fixed without changing the rest.

[![Noeulpo, a town with a mountain, a railway and a harbour](https://cynilyn.github.io/diorama/noeulpo.jpg)](https://cynilyn.github.io/diorama/en.html)

You can open six towns in the [demo](https://cynilyn.github.io/diorama/en.html) without installing anything.

| [![Solyeoul](https://cynilyn.github.io/diorama/solyeoul.jpg)](https://cynilyn.github.io/diorama/solyeoul.html?lang=en) | [![Deulmaru](https://cynilyn.github.io/diorama/deulmaru.jpg)](https://cynilyn.github.io/diorama/deulmaru.html?lang=en) |
|---|---|
| Solyeoul, a mountain town in a river bend | Deulmaru, a market village among rice fields |
| [![Fellenbruck](https://cynilyn.github.io/diorama/fellenbruck.jpg)](https://cynilyn.github.io/diorama/fellenbruck.html?lang=en) | [![Portolume](https://cynilyn.github.io/diorama/portolume.jpg)](https://cynilyn.github.io/diorama/portolume.html?lang=en) |
| Fellenbruck, an old European town | Portolume, a harbour of the European south |
| [![Wanhoi](https://cynilyn.github.io/diorama/wanhoi.jpg)](https://cynilyn.github.io/diorama/wanhoi.html?lang=en) | |
| Wanhoi, a city centre in the style of Hong Kong | |

You can write your request in English, and the AI answers in English. The buttons and place names in a town are in English too, unless your browser is set to Korean. The skill itself is written in Korean, though. There are three styles: Korean (the default), old European and Hong Kong. Other styles are not built in. Shop signs are in Korean, German, Italian or Chinese, depending on the style. The buttons are explained [below](#looking-around).

## Install

```sh
npx skills add cynilyn/diorama
```

It asks which tool you use, and whether to install for this project only or for all projects. To skip the questions, add `-a claude-code -y`, and `-g` to have it in every project. For Codex, use `-a codex`. `npx skills update` gets you a newer version.

You need Node 22.20 or later, and Chrome or Edge. The first town also needs an internet connection, because Three.js and the other dependencies are downloaded then.

To install by hand, copy the folder `skills/town-diorama` to `~/.claude/skills/` (`~/.agents/skills/` for Codex).

## Use

```text
/town-diorama a town with a mountain behind it and a harbour in front
```

In Codex, type `$town-diorama` instead. Describe the terrain, the mood, the size and anything it must have. The AI decides the rest. If you give it nothing, it asks a few questions.

```text
/town-diorama An old European village on a canal, 600 m, with a market square and a castle on the hill.
```

A town can be 300 to 1500 m wide. 400 m is a village, 600 m a small town.

Along the way your tool may ask for permission to run `node …/tools/make.mjs`. Allow it: that step takes screenshots with headless Chrome so that the AI can check its own work. If Codex on Windows reports `spawn EPERM`, let that one command run outside the sandbox.

You end up with one HTML file, about 1.8 MB for a 600 m town. Double-click it and it opens, even offline. You can send that file to anyone.

### Looking around

Drag to move, right-drag (or Shift-drag) to turn, scroll to zoom. On a phone, drag with one finger, pinch to zoom and twist two fingers to turn. Small screens show only the icons.

| Button | Icon | What it does |
|---|---|---|
| Weather | cloud | time of day, season, weather and the language of the page |
| Night / Day | moon / sun | switches to night / back to day |
| Walk | walking person | puts you on the street. Walk with WASD, drag to look around, leave with Esc. On a phone, use the pad at the bottom left, and the button at the top left to leave |

The page is in Korean in a Korean browser and in English in any other. To choose the language for the people you send a link to, add `?lang=en` or `?lang=ko` to the address.

On a phone the town starts paused. Press the play button at the top to get cars and people moving.

### Fixing things

Move the view to the spot that looks wrong, copy the address from the address bar, and paste it into the chat with a note on what is wrong. The address contains the position and angle, so the AI can look at the same spot.

```text
…/deulmaru.html?at=0.41,0.05,-0.62,0.3,30,35  the garden wall of this house has a gap, please fix it
add a railway station
keep the streets, but give me different houses
```

Fixing one spot changes only the block it is in. The rest of the town stays the same.

## What you can ask for

Mountains, sea, rivers, fields, main roads and alleys, flyovers, railways and subway stations, apartment blocks, low-rise flats, traditional Korean houses, markets, schools, hospitals, factories and harbours. There are smaller things as well, such as driving ranges and bathhouses. The full list is in the [catalogue](skills/town-diorama/docs/catalogue.md) (in Korean). For anything that is not on it, the AI builds a model for that one town.

You can switch between day and night, four seasons, rain and snow. Cars stop at red lights and buses stop at bus stops.

The buildings in this list are Korean. European towns have their own set: a market square, town hall, church, castle, ruin, windmill, vineyard, canal and tram, with half-timbered houses around the square. Ask for a Hong Kong style city and you get narrow shop buildings under layers of signs.

## Models and cost

You need a model that accepts images. The time is from the request to the finished town, not counting the one-time install. The cost is the tokens used at API list prices.

| Model | Time | Cost per town | Notes |
|---|---|---|---|
| Sonnet 5.6 | 4-5 min | $0.60 | Recommended. Results are close to those of the more expensive models |
| Opus 5.6 | 6-12 min | $1.70-2.00 | Follows every step of the skill. Good for long lists of requirements |
| Fable 5.2 | 4-6 min | $1.80-2.10 | Results and cost are close to Opus. Skipped one step each time |
| Haiku 5.5 | 1-5 min | under $0.10 | For drafts. With more requirements it can make odd choices, like a driving range in the middle of the houses |
| GPT-6.3 Astra (Codex) | 2-3 min | $0.65 | Recommended for Codex. It sometimes skips the close-up check, so tell it to go through all the steps |

I would not use GPT-6 Luna: it finished 4 of 11 towns. Each row comes from only three runs, so treat the numbers as a rough guide. See [bench/README.md](bench/README.md) (in Korean) for how they were measured.

## Good to know

- It cannot recreate real places. It uses no map data, and every town is made up.
- It cannot make motorway interchanges yet.
- The towns above are examples that I reworked many times. Your first result may have awkward spots.
- Towns over 900 m take longer to make and to open.
- On a slow phone it can take about 8 seconds until you see the town, and more than 20 until everything is drawn.

## Working on the code

[CONTRIBUTING.md](CONTRIBUTING.md) (in Korean) explains the folders and how to run the tests. If you clone the repository and want an AI to make a town from it, tell it to read [SKILL.md](skills/town-diorama/SKILL.md).

## License

[MIT](LICENSE). You can use the towns you make however you like. Just keep the Three.js license text in the HTML file. Third-party software is listed in [THIRD-PARTY.md](THIRD-PARTY.md).
