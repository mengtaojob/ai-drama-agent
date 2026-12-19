import { folder, load, timeline } from "./projects.ts";
import { render } from "./render.ts";
const p = load(process.argv[2]);
if (p.revision !== Number(process.argv[3])) throw Error("版本已变化");
await render(
  JSON.stringify(timeline(p), null, 2),
  folder(p.id) + "/" + p.revision,
  process.argv[4] === undefined ? undefined : Number(process.argv[4]),
);
