// Loaded before every test, see run.mjs: "#town/…" is the example town, and Three.js is that of the skill.
import { example } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

registerTown(example("noeulpo"));
