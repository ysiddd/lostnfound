export function requireThat(ok, message = "Access denied.", status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export const now = () => Math.floor(Date.now() / 1000);
export const id = () => crypto.randomUUID().replaceAll("-", "");
export const clean = (s, max = 180) =>
  typeof s === "string" ? s.trim().slice(0, max) : "";
export const fields = (r, keys) =>
  Object.fromEntries(
    keys.split(" ").map((k) => [k, clean(r[k], k === "notes" ? 1800 : 300)]),
  );
export async function digest(text) {
  const data = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(data), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export function init(sql) {
  for (const q of [
    "CREATE TABLE IF NOT EXISTS rooms(w TEXT PRIMARY KEY, config TEXT)",
    "CREATE TABLE IF NOT EXISTS accounts(w TEXT, person TEXT, secret TEXT, name TEXT, PRIMARY KEY(w,person), UNIQUE(w,secret))",
    "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,w TEXT,person TEXT,expiry INTEGER)",
    "CREATE TABLE IF NOT EXISTS docs(w TEXT,id TEXT,kind TEXT,doc TEXT,PRIMARY KEY(w,id))",
    "CREATE TABLE IF NOT EXISTS files(w TEXT,id TEXT,author TEXT,created INTEGER,mime TEXT,data BLOB,PRIMARY KEY(w,id))",
    "CREATE TABLE IF NOT EXISTS usage(bucket TEXT PRIMARY KEY,n INTEGER,expiry INTEGER)",
  ])
    sql(q);
}
export function store(sql, w) {
  const query = (q, ...params) => sql(q, w, ...params);
  const one = (q, ...params) => query(q, ...params)[0];
  const get = (id, kind) => {
    const row = one("select doc from docs where w=? and id=?", id);
    requireThat(row, "Record unavailable.", 404);
    const r = JSON.parse(row.doc);
    requireThat(!kind || kind === r.kind, "Choose a valid record.", 422);
    return r;
  };
  const list = (kind) =>
    query(
      "select doc from docs where w=?" +
        (kind ? " and kind=?" : "") +
        " order by rowid desc",
      ...(kind ? [kind] : []),
    ).map((x) => JSON.parse(x.doc));
  function put(r) {
    query(
      "insert or replace into docs values(?,?,?,?)",
      r.id,
      r.kind,
      JSON.stringify(r),
    );
    return r;
  }
  function create(kind, props) {
    return put({ ...props, id: id(), kind, created: now() });
  }
  function limit(key, count, seconds = 3600) {
    const bucket = key + "/" + Math.floor(now() / seconds);
    const n = sql(
      "insert into usage values(?,1,?) on conflict(bucket) do update set n=n+1 returning n",
      bucket,
      now() + seconds,
    )[0].n;
    requireThat(n <= count, "Too many requests. Please try again later.", 429);
  }
  async function credential(person, name) {
    const pass = id();
    const hash = await digest(pass);
    if (person !== "admin") get(person, "person");
    query("delete from sessions where w=? and person=?", person);
    query(
      "insert or replace into accounts values(?,?,?,?)",
      person,
      hash,
      name,
    );
    return pass.match(/.{4}/g).join("-");
  }
  async function session(person) {
    const token = id() + id(),
      hash = await digest(token);
    sql("delete from sessions where expiry<=?", now());
    sql("delete from usage where expiry<=?", now());
    query(
      "insert into sessions(w,token,person,expiry) values(?,?,?,?)",
      hash,
      person,
      now() + 28800,
    );
    return { token, w };
  }
  function erase() {
    for (const table of ["accounts", "sessions", "docs", "files", "rooms"])
      query("delete from " + table + " where w=?");
  }
  return {
    query,
    one,
    get,
    list,
    put,
    create,
    limit,
    credential,
    session,
    erase,
  };
}
