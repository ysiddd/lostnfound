// Read-only conversion of the previous shared desk into private v2 backup files.
// Duplicate names and unassigned records stay on unissued placeholder profiles.
import { DatabaseSync } from "node:sqlite";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { id } from "./store.mjs";
const dir = process.env.DATA_DIR || "data";
const sql = new DatabaseSync(resolve(dir, "workspaces.sqlite"), {
  readOnly: true,
});
const target = resolve(dir, "converted");
mkdirSync(target, { recursive: true, mode: 0o700 });
for (const { id: w, config } of sql.prepare("select * from spaces").all()) {
  const ids = new Map();
  const ref = (k) => {
    if (!ids.has(k)) ids.set(k, id());
    return ids.get(k);
  };
  const records = sql
    .prepare("select doc from records where workspace_id=?")
    .all(w)
    .map((x) => JSON.parse(x.doc));
  const people = records
    .filter((r) => r.kind === "person")
    .map((x) => ({ ...x }));
  const blobs = new Map(
    sql
      .prepare("select * from media where workspace_id=?")
      .all(w)
      .map((f) => [f.id, f]),
  );
  let incomplete = 0;
  const files = [];
  for (const r of [...records]) {
    if (["item", "lost"].includes(r.kind)) {
      const choices = people.filter(
        (p) => p.name && p.name === r.name && (!r.group || r.group === p.group),
      );
      let owner = choices.length === 1 ? choices[0] : null;
      if (!owner) {
        owner = {
          kind: "person",
          id: ref(id()),
          name: r.name || "Unassigned",
          group: "Review owner",
          created: r.created,
        };
        records.push(owner);
        ids.set(owner.id, owner.id);
      }
      r.owner = ref(owner.id);
    }
    if (["found", "item"].includes(r.kind) && !blobs.has(r.photo)) incomplete++;
    for (const k of ["photo", "audio"])
      if (r[k] && blobs.has(r[k])) {
        const f = blobs.get(r[k]);
        if (!files.some(([key]) => key === ref(f.id)))
          files.push([
            ref(f.id),
            f.mime,
            Buffer.from(f.data).toString("base64"),
          ]);
        r[k] = ref(r[k]);
      }
    r.photos = r.photo ? [r.photo] : [];
    r.changed = id();
    for (const k of ["id", "link", "report", "receipt"])
      if (r[k]) r[k] = ref(r[k]);
    for (const k of ["value", "verified", "matches", "checked_revision"])
      delete r[k];
  }
  if (incomplete) {
    console.log(w, "Skipped. Missing required photos:", incomplete);
    continue;
  }
  const out = resolve(target, w + ".json");
  writeFileSync(
    out,
    JSON.stringify({ version: 2, config: JSON.parse(config), records, files }),
    { mode: 0o600, flag: "wx" },
  );
  console.log("Converted", w, records.length, "records");
}
