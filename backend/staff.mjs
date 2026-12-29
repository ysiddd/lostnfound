import { now, id, clean, fields, requireThat } from "./store.mjs";
import { assistant, encode, decode } from "./intelligence.mjs";
const valid = (ok, msg = "Check your selection.") => requireThat(ok, msg, 422);
export async function adminTools({
  db,
  w,
  c,
  op,
  body: b,
  ai,
  user,
  atomic,
  config,
  post,
  env,
  ip,
}) {
  const { get, list, put, create, query } = db;
  const update = (cfg) =>
    query("update rooms set config=?2 where w=?1", JSON.stringify(cfg));
  if (!post) {
    if (op === "backup") {
      const files = query(
        "select id,mime,length(data) as size from files where w=? and created=0",
      );
      valid(
        files.reduce((n, f) => n + f.size, 0) < 19000000,
        "Use CSV exports for larger collections.",
      );
      return {
        version: 2,
        config: c,
        records: list(),
        files: files.map((f) => [
          f.id,
          f.mime,
          encode(
            db.one("select data from files where w=? and id=?", f.id).data,
          ),
        ]),
      };
    }
    if (/^export\/(item|handover|found)$/.test(op)) {
      const keys =
        "id created title code name category color notes marks tags location stored_at status returned_to verified_by returned_at".split(
          " ",
        );
      const csv = list(op.slice(7)).map((r) =>
        keys
          .map((k) => {
            let v = String(
              k === "name" && r.owner
                ? get(r.owner, "person").name
                : (r[k] ?? ""),
            );
            if (/^[=+@\-\s]/.test(v)) v = "'" + v;
            return '"' + v.replaceAll('"', '""') + '"';
          })
          .join(","),
      );
      return new Response([keys.join(","), ...csv].join("\r\n"), {
        headers: { "Content-Type": "text/csv" },
      });
    }
  }
  if (post)
    switch (op) {
      case "student-key":
        return { pass: await db.credential(get(b.id, "person").id, "") };
      case "people":
        return atomic(() => {
          valid(Array.isArray(b) && b.length <= 500);
          return b
            .filter((p) => clean(p.name))
            .map(
              (p) =>
                create("person", fields(p, "name group contact language")).id,
            );
        });
      case "config":
        return atomic(() => {
          const conf = config({ ...b.config, manual: c.manual });
          for (const [k, from, to] of b.renames || []) {
            valid(["location", "category", "stored_at"].includes(k));
            for (const r of list())
              if (r[k] === from) put({ ...r, [k]: clean(to) });
          }
          update(conf);
        });
      case "key": {
        if (!b.off) await assistant(env.SARVAM_API_KEY, db, ip, w).test();
        update({ ...c, manual: !!b.off });
        return;
      }
      case "reset":
        valid(b.confirm === w);
        return atomic(db.erase);
      case "restore":
        return atomic(() => {
          valid(
            !list().length && b.version === 2,
            "Restore a v2 backup inside an empty workspace.",
          );
          const good = (x) => typeof x === "string" && /^[a-f0-9]{32}$/.test(x);
          for (const [key, mime, data] of b.files) {
            valid(good(key) && ["image/jpeg", "audio/wav"].includes(mime));
            query(
              "insert into files values(?,?,?,?,?,?)",
              key,
              "admin",
              0,
              mime,
              decode(data),
            );
          }
          for (const r of b.records) {
            valid(
              good(r.id) &&
                [
                  "person",
                  "found",
                  "lost",
                  "item",
                  "event",
                  "handover",
                  "message",
                  "trace",
                ].includes(r.kind),
            );
            delete r.verified;
            delete r.matches;
            put(r);
          }
          for (const r of list()) {
            if (["item", "lost"].includes(r.kind)) get(r.owner, "person");
            if (["found", "lost", "item"].includes(r.kind)) {
              valid(
                typeof r.title === "string" &&
                  Array.isArray(r.photos) &&
                  r.photos.length <= 6,
              );
              for (const k of r.photos)
                valid(
                  db.one(
                    "select 1 from files where w=? and id=? and mime='image/jpeg'",
                    k,
                  ),
                );
              if (r.kind !== "lost") valid(r.photos.length > 0);
            }
          }
          update(config({ ...b.config, name: c.name }));
        });
      case "check": {
        const r = get(b.id, "found"),
          target = r.link ? get(r.link) : r;
        valid(target.answer, "No private detail saved.");
        if (b.reveal) return { detail: target.answer };
        const verdict = await ai.verify(target.answer, clean(b.reply));
        const current = get(r.id);
        valid(
          current.link === r.link && get(target.id).changed === target.changed,
        );
        put({
          ...current,
          verified: verdict === "VERIFIED" ? now() : 0,
          revision: target.changed,
        });
        return { verdict };
      }
      case "status":
        return atomic(() => {
          const action = b.status;
          for (const key of b.ids) {
            const r = get(key);
            if (r.kind === "lost") {
              valid(["Open", "Closed"].includes(action));
              put({ ...r, status: action });
              continue;
            }
            valid(
              r.kind === "found" &&
                [
                  "On hold",
                  "Returned",
                  "Unclaimed",
                  "Archived",
                  "Donated",
                ].includes(action),
            );
            valid(
              r.status !== "Returned" || action === "Unclaimed",
              "Reopen the item first.",
            );
            if (action === "Returned") {
              const target = r.link ? get(r.link) : r;
              valid(
                ["Unclaimed", "On hold"].includes(r.status) &&
                  clean(b.returned_to),
                "Choose an open item and collector.",
              );
              valid(
                target.answer
                  ? r.verified > now() - 900 && target.changed === r.revision
                  : b.proof === true,
                "Check ownership before pickup.",
              );
              const audit = {
                ...fields(b, "returned_to handover_note"),
                verified_by: user,
                returned_at: now(),
              };
              Object.assign(r, audit, {
                receipt: create("handover", {
                  report: key,
                  title: r.title,
                  ...audit,
                }).id,
              });
              if (target.kind === "lost") put({ ...target, status: "Closed" });
              if (target.kind === "item")
                for (const lost of list("lost"))
                  if (lost.item === target.id)
                    put({ ...lost, status: "Closed" });
            } else if (action === "On hold" && b.link) {
              const target = get(b.link);
              valid(
                target.kind === "item" ||
                  (target.kind === "lost" && target.status === "Open"),
              );
              r.link = target.id;
            } else if (
              action === "Unclaimed" ||
              (action === "On hold" && b.link === "")
            ) {
              for (const k of [
                "link",
                "receipt",
                "returned_to",
                "returned_at",
                "verified_by",
                "handover_note",
              ])
                delete r[k];
            }
            put({ ...r, status: action, verified: 0 });
          }
        });
      case "message": {
        const result = await ai.message(
          clean(b.text, 1800),
          clean(b.language),
          b.voice,
        );
        let audio = "";
        if (result.audio) {
          audio = id();
          query(
            "insert into files values(?,?,?,?,?,?)",
            audio,
            "admin",
            0,
            "audio/wav",
            decode(result.audio),
          );
        }
        return create("message", { ...result, title: clean(b.contact), audio });
      }
      case "sent":
        return put({ ...get(b.id, "message"), sent: now() });
    }
  requireThat(false, "Unknown action.", 404);
}
