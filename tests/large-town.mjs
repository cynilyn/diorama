// Loaded before the tests in large/, see run.mjs: "#town/…" is a town of 900 m, which has more parts
// than are shown close up at once.
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { filesOf } from "../skills/town-diorama/maker/town.mjs";
import { folderWith, plain } from "./examples.mjs";

const lines = [-360, -240, -120, 0, 120, 240, 360];
registerTown(folderWith(filesOf(plain({
  size: 900,
  streets: lines.flatMap((n) => [{ kind: "minor", p: [[-450, n], [450, n]] }, { kind: "minor", p: [[n, -450], [n, 450]] }]),
}))));
