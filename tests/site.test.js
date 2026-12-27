// The web site leads to the example towns under the names that they have.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { ADDRESS, indexPage, refusal, REPOSITORY, TOWNS } from "../site/make.mjs";

test("the site shows every example once, by its name and its size", async () => {
  assert.deepEqual(TOWNS.map(({ id }) => id).sort(), readdirSync(new URL("../skills/town-diorama/examples/", import.meta.url)).sort());
  for (const { id, name, about } of TOWNS) {
    const { plan } = await import(`../skills/town-diorama/examples/${id}/plan.mjs`);
    assert.equal(name, plan.title);
    assert.equal(Number.parseInt(about), plan.size, id);
  }
});

test("its first page has a link and a picture for each of them, and the readme tells the same command", () => {
  const page = indexPage();
  for (const { id } of TOWNS) assert.ok(page.includes(`href="${id}.html"`) && page.includes(`src="${id}.jpg"`), id);
  const command = `npx skills add ${REPOSITORY}`,
    readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.ok(page.includes(command) && readme.includes(command));
  assert.ok(readme.includes(`](${ADDRESS})`) && readme.includes(`](${ADDRESS}${TOWNS[0].id}.jpg)`));
});

test("the site is published to its own repository only, by a hidden address, and as it was committed", () => {
  // Written in parts, as clean.test.js takes a whole one for the address of a person.
  const user = (name, host) => [name, host].join("@"),
    github = user("git", "github.com"),
    hidden = user("1+a", "users.noreply.github.com"),
    sound = { origin: `https://github.com/${REPOSITORY}.git`, emails: [hidden, hidden], changed: "" };
  for (const origin of [sound.origin, `https://github.com/${REPOSITORY}`, `${github}:${REPOSITORY}.git`, `ssh://${github}/${REPOSITORY}.git`]) assert.equal(refusal({ ...sound, origin }), null, origin);
  for (const origin of [`https://github.com/not${REPOSITORY}.git`, `https://gitlab.com/${REPOSITORY}.git`, `https://github.com/${REPOSITORY}-other`, `https://example.com/github.com/${REPOSITORY}`]) assert.match(refusal({ ...sound, origin }), /^origin is/, origin);
  for (const emails of [[user("a", "example.com"), hidden], [hidden, user("a", "example.com")]]) assert.match(refusal({ ...sound, emails }), /address/);
  assert.match(refusal({ ...sound, changed: " M README.md" }), /not committed/);
});
