import {
  store,
  id,
  clean,
  fields,
  now,
  digest,
  requireThat as check,
} from "./store.mjs";
import { assistant, rank } from "./intelligence.mjs";
import { adminTools } from "./staff.mjs";

const valid = (ok, message) => check(ok, message, 422);
const open = (r) => ["Unclaimed", "On hold"].includes(r.status);
const itemFields =
  "title category color brand tags marks label notes location stored_at finder question";
const allowedOrigins = ["https://ysidd.xyz"];
function config(c) {
  valid(
    c?.name?.trim() &&
      ["categories", "bins", "locations"].every(
        (k) => Array.isArray(c[k]) && c[k].every((x) => typeof x === "string"),
      ),
    "Check your workspace settings.",
  );
  return {
    ...fields(c, "name preset term language place person contact group color"),
    days: Math.max(1, Number(c.days) || 14),
    locations: c.locations,
    categories: c.categories,
    bins: c.bins,
    archived: c.archived || {},
    manual: !!c.manual,
  };
}
export async function serve(req, env, sql, atomic) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  });
  const origin = req.headers.get("Origin");
  if (
    origin &&
    (allowedOrigins.includes(origin) ||
      (env.LOCAL && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)))
  ) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization,content-type");
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  } else if (origin) return new Response(null, { status: 403 });
  if (req.method === "OPTIONS")
    return new Response(null, { headers, status: 204 });
  try {
    const result = await route(req, env, sql, atomic);
    if (result instanceof Response) {
      headers.forEach((v, k) => result.headers.set(k, v));
      return result;
    }
    return Response.json(result ?? true, { headers });
  } catch (e) {
    if (!e.status)
      console.error("Request failed", e.name, e.stack?.split("\n")[1]);
    return Response.json(
      {
        detail: e.status
          ? e.message
          : "Couldn’t complete this step. Check your input and try again.",
      },
      { headers, status: e.status || 400 },
    );
  }
}
async function route(req, env, sql, atomic) {
  const url = new URL(req.url),
    path = url.pathname,
    post = req.method === "POST";
  if (path === "/health") return { ready: true, version: 2 };
  check(post || req.method === "GET", "Invalid method", 405);
  const creating = path === "/api/create" && post;
  const w = creating ? id().slice(0, 12).toUpperCase() : path.split("/")[3];
  check(
    creating || /^\/api\/w\/[A-F0-9]{12}\//.test(path),
    "Check the workspace code.",
    404,
  );
  const db = store(sql, w),
    { one, query, list, get, create, put, limit } = db;
  const ip = req.headers.get("cf-connecting-ip") || "local";
  const op = path.split("/").slice(4).join("/");
  const size = Number(req.headers.get("content-length") || 0);
  check(
    size <= (op === "restore" ? 28000000 : op === "voice" ? 4500000 : 1500000),
    "Use a smaller file.",
    413,
  );
  const body = post && !["photo", "voice"].includes(op) ? await req.json() : {};
  if (post && !creating && op !== "restore" && op !== "people")
    check(JSON.stringify(body).length < 100000, "Shorten this entry.", 413);
  if (creating) {
    limit("create" + ip, 12);
    const c = config(body.config),
      name = clean(body.name);
    valid(name, "Enter your name.");
    query("insert into rooms values(?,?)", JSON.stringify(c));
    const pass = await db.credential("admin", name);
    return { ...(await db.session("admin")), pass };
  }
  const room = one("select config from rooms where w=?");
  check(room, "Check the workspace code.", 404);
  const c = JSON.parse(room.config);
  if (op === "confirm" && !post)
    return { name: c.name, w, ready: list("item").length > 0 };
  if (op === "login" && post) {
    limit("login" + ip, 35, 600);
    if (body.role === "guest") return db.session("guest:" + id());
    const pass = clean(body.pass).replace(/[-\s]/g, "").toLowerCase();
    const a = one(
      "select person from accounts where w=? and secret=?",
      await digest(pass),
    );
    check(
      a && (a.person === "admin" ? "admin" : "student") === body.role,
      "Check your role and sign-in key.",
      403,
    );
    return db.session(a.person);
  }
  const token = await digest(req.headers.get("Authorization") || "");
  const s = one(
    "select person from sessions where w=? and token=? and expiry>?",
    token,
    now(),
  );
  check(s, "Please sign in again.", 401);
  const who = s.person,
    admin = who === "admin",
    guest = who.startsWith("guest:"),
    student = !admin && !guest;
  const user = admin
    ? one("select name from accounts where w=? and person='admin'").name
    : guest
      ? "Guest"
      : get(who, "person").name;
  const items = list("item"),
    ready = items.length > 0;
  if (op === "logout" && post)
    return query("delete from sessions where w=? and token=?", token);
  const ai = assistant(!c.manual && env.SARVAM_API_KEY, db, ip, w);
  const profile = {
    user,
    role: admin ? "admin" : student ? "student" : "guest",
    live: ai.live,
    ready,
  };
  if (op === "state" && !post) {
    if (guest) return { ...profile, c: { name: c.name }, records: [] };
    if (student) {
      const records = [...items, ...list("lost")]
        .filter((r) => r.owner === who)
        .map((r) => ({
          id: r.id,
          kind: r.kind,
          code: r.code,
          title: r.title,
          color: r.color,
          category: r.category,
          photos: r.photos,
          photo: r.photo,
          status: r.status,
          created: r.created,
        }));
      return { ...profile, records, c: { name: c.name } };
    }
    const records = list();
    const roster = new Map(
      records.filter((r) => r.kind === "person").map((r) => [r.id, r]),
    );
    const pending = records.filter((r) => r.kind === "found" && open(r));
    for (const r of records) {
      if (r.answer) r.private = true;
      delete r.answer;
      if (r.kind === "lost" || r.kind === "found") {
        const candidates = r.kind === "lost" ? pending : items;
        const fresh = rank(r, candidates);
        r.matches =
          r.matches?.filter((m) =>
            candidates.some((x) => x.id === m.id && x.changed === m.changed),
          ) || [];
        if (r.kind === "lost" && r.status === "Open") {
          for (const find of pending) {
            const reverse = find.losses?.find(
              (m) => m.id === r.id && m.changed === r.changed,
            );
            if (reverse && !r.matches.some((x) => x.id === find.id))
              r.matches.push({
                ...reverse,
                id: find.id,
                changed: find.changed,
              });
          }
        }
        r.matches.push(
          ...fresh.filter((m) => !r.matches.some((x) => x.id === m.id)),
        );
        r.matches = r.matches.sort((a, b) => b.score - a.score).slice(0, 6);
        if (
          r.matches.length > 1 &&
          r.matches[0].score - r.matches[1].score < 0.12
        )
          r.matches[0].confident = false;
      }
      if (r.owner)
        Object.assign(
          r,
          fields(roster.get(r.owner) || {}, "name group contact language"),
        );
    }
    return { ...profile, c, records };
  }
  const file = (k) => {
    const row = one("select author,mime,data from files where w=? and id=?", k);
    check(
      row &&
        (admin ||
          row.author === who ||
          (student &&
            items.some((x) => x.owner === who && x.photos.includes(k)))),
      "Photo unavailable.",
      404,
    );
    return row;
  };
  if (op.startsWith("media/") && !post) {
    const f = file(op.slice(6));
    return new Response(f.data, { headers: { "Content-Type": f.mime } });
  }
  if (!post) {
    check(admin);
    return adminTools({ db, w, c, op, body, ai, user, atomic, config, post });
  }
  check(
    admin || ready,
    "Your teacher needs to register a belonging first.",
    409,
  );
  if (op === "photo" || op === "voice") {
    limit("files" + ip, admin ? 180 : 45);
    const f = (await req.formData()).get("file");
    valid(f && f.size > 0, "Choose a file.");
    if (op === "voice")
      return ai.voice(
        f,
        admin
          ? [
              ...c.locations,
              ...c.categories,
              ...list("person").map((p) => p.name),
            ]
          : c.locations,
      );
    const data = await f.arrayBuffer(),
      b = new Uint8Array(data);
    valid(
      b[0] === 255 && b[1] === 216 && b[2] === 255 && data.byteLength < 950000,
      "Use a JPEG under 950 KB.",
    );
    const key = id();
    query(
      "delete from files where w=? and created>0 and created<?",
      now() - 86400,
    );
    query(
      "insert into files values(?,?,?,?,?,?)",
      key,
      who,
      now(),
      "image/jpeg",
      data,
    );
    return { path: key };
  }
  function photos(r) {
    const keys = r.photos || (r.photo ? [r.photo] : []);
    valid(Array.isArray(keys) && keys.length <= 6, "Choose up to six angles.");
    for (const k of keys)
      valid(file(k).mime === "image/jpeg", "Choose a photo.");
    return keys;
  }
  if (op === "analyze") {
    limit("analysis" + ip, admin ? 100 : 25);
    const keys = photos(body);
    valid(keys.length, "Add a photo first.");
    return ai.inspect(
      keys.map((k) => file(k).data),
      body,
    );
  }
  if (op === "save") {
    limit("reports" + ip, admin ? 240 : 45);
    valid(
      Array.isArray(body) && body.length > 0 && body.length <= 12,
      "Choose one to twelve records.",
    );
    const prepared = [];
    for (const raw of body) {
      const kind = raw.kind;
      check(
        ["item", "person", "found", "lost"].includes(kind) &&
          (admin ||
            (!raw.id &&
              body.length === 1 &&
              (kind === "found" || (student && kind === "lost")))),
      );
      const old = raw.id ? get(raw.id, kind) : null;
      const r = {
        ...old,
        id: old?.id || id(),
        created: old?.created || now(),
        kind,
        changed: id(),
      };
      if (kind === "person") {
        Object.assign(r, fields(raw, "name group contact language"));
        valid(r.name, "Enter a name.");
      } else {
        Object.assign(r, fields(raw, itemFields));
        valid(r.title, "Enter an item name.");
        r.photos = photos(raw);
        r.photo = r.photos[0] || "";
        if (admin && clean(raw.answer)) r.answer = clean(raw.answer);
        if (kind === "item") {
          r.owner = get(raw.owner || "", "person").id;
          valid(r.photos.length, "Add a photo to register this belonging.");
          r.code =
            clean(raw.code).toUpperCase() ||
            "LF-" + id().slice(0, 8).toUpperCase();
          valid(
            /^[A-Z0-9_-]{1,40}$/.test(r.code),
            "Use letters, digits, hyphens or underscores.",
          );
        } else {
          valid(ready, "Register a belonging first.");
          if (!admin) {
            delete r.question;
            delete r.stored_at;
            r.finder = user;
          }
          if (kind === "found") {
            valid(r.photos.length, "Add a photo of what you found.");
            r.status ??= "Unclaimed";
          } else {
            check(!guest);
            r.owner = student ? who : get(raw.owner || "", "person").id;
            r.status ??= "Open";
          }
          if (raw.item && kind === "lost") {
            const item = get(raw.item, "item");
            check(item.owner === r.owner);
            r.item = item.id;
          }
          const candidates =
            kind === "found" ? items : list("found").filter(open);
          const losses =
            kind === "found"
              ? list("lost").filter((x) => x.status === "Open" && !x.item)
              : [];
          const [matches, reverse] = await Promise.all([
            ai.match(r, candidates, fileForMatch),
            ai.match(r, losses, fileForMatch),
          ]);
          r.matches = matches;
          if (kind === "found") r.losses = reverse;
        }
      }
      prepared.push({
        r,
        old,
        source: admin && kind === "item" ? raw.source : null,
      });
    }
    function fileForMatch(k) {
      return one("select data from files where w=? and id=?", k)?.data;
    }
    atomic(() => {
      check(
        one(
          "select 1 from sessions where w=? and token=? and expiry>?",
          token,
          now(),
        ),
        "Sign in again.",
        401,
      );
      for (const { r, old, source } of prepared) {
        if (old)
          valid(
            JSON.stringify(get(old.id)) === JSON.stringify(old),
            "Record changed. Refresh to continue.",
          );
        if (r.code)
          valid(
            !list("item").some((x) => x.id !== r.id && x.code === r.code),
            "That label code is in use.",
          );
        for (const key of r.photos || [])
          query("update files set created=0 where w=? and id=?", key);
        put(r);
        if (source) {
          const find = get(source, "found");
          valid(
            open(find) && !find.link,
            "This item is already linked or closed.",
          );
          put({ ...find, link: r.id, status: "On hold" });
        }
      }
    });
    if (admin) return prepared.map((x) => x.r.id);
    const r = prepared[0].r,
      m = r.matches[0];
    return {
      receipt: r.id.slice(0, 8),
      score: m?.score || 0,
      likely: !!m?.confident,
    };
  }
  check(admin);
  return adminTools({
    db,
    w,
    c,
    op,
    body,
    ai,
    user,
    atomic,
    config,
    post,
    env,
    ip,
  });
}
