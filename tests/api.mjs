import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { serve } from "../backend/api.mjs";
import { init } from "../backend/store.mjs";
import { rank } from "../backend/intelligence.mjs";
const db = new DatabaseSync(":memory:");
const sql = (q, ...args) =>
  db
    .prepare(q)
    .all(
      ...args.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x)),
    );
function atomic(fn) {
  db.exec("begin");
  try {
    const result = fn();
    db.exec("commit");
    return result;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
init(sql);
const config = {
  name: "School",
  preset: "School",
  locations: ["Desk"],
  bins: [],
  categories: [],
  days: 14,
};
const base = "https://api.example/api/";
const create = () => call({}, "/create", { config, name: "Anita" });
async function call(auth, path, data, status = 200) {
  const url =
    base + (path.startsWith("/") ? path.slice(1) : "w/" + auth.w + "/" + path);
  const res = await serve(
    new Request(url, {
      headers: { authorization: auth.token || "", origin: "https://ysidd.xyz" },
      method: data ? "POST" : "GET",
      body: data instanceof FormData ? data : JSON.stringify(data),
    }),
    {},
    sql,
    atomic,
  );
  assert.equal(
    res.status,
    status,
    path + " · " + (res.status !== status ? await res.text() : ""),
  );
  if (res.headers.get("content-type")?.startsWith("application/json"))
    return res.json();
  return res;
}
async function photo(auth) {
  const f = new FormData();
  f.append(
    "file",
    new Blob([readFileSync("backend/samples/00.jpg")]),
    "test.jpg",
  );
  return (await call(auth, "photo", f)).path;
}
const admin = await create();
const login = (role, pass) => call(admin, "login", { role, pass });
const guest = await login("guest");
const [alex, sam] = await call(admin, "people", [
  { name: "Alex", contact: "Private" },
  { name: "Sam" },
]);
const issue = async (id) => (await call(admin, "student-key", { id })).pass;
const key = await issue(alex),
  student = await login("student", key),
  other = await login("student", await issue(sam));
const img = await photo(admin);
const item = {
  kind: "item",
  owner: alex,
  title: "Blue bottle",
  photos: [img],
  answer: "green tape",
  code: "LF-100",
};
const report = { kind: "found", title: item.title, photos: [img] };
const read = (auth) => call(auth, "state");
const docs = async () => (await read(admin)).records;
await test("registry must come first", async () => {
  await call(guest, "photo", new FormData(), 409);
  await call(admin, "save", [report], 422);
  await call(admin, "save", [{ ...item, owner: "" }], 404);
  await call(admin, "save", [{ ...item, photos: [] }], 422);
});
const [iid] = await call(admin, "save", [item]);
await test("unique label codes and batch rollback", async () => {
  await call(admin, "save", [{ ...item, code: "NEW" }, item], 422);
  assert.equal((await docs()).filter((r) => r.kind === "item").length, 1);
});
await test("admin key is role bound", async () => {
  await call(admin, "login", { role: "admin", pass: key }, 403);
  await call(admin, "login", { role: "student", pass: admin.pass }, 403);
  const auth = await login("admin", admin.pass);
  await call(auth, "logout", {});
  await call(auth, "state", undefined, 401);
});
await test("separate students and guests see no other records or media", async () => {
  for (const auth of [guest, other]) {
    assert.deepEqual((await read(auth)).records, []);
    await call(auth, "media/" + img, undefined, 404);
  }
  const records = (await read(student)).records;
  assert.equal(records.length, 1);
  assert.ok(!JSON.stringify(records).includes("green tape"));
  await call(student, "media/" + img);
  assert.ok(!(await docs()).find((x) => x.id === iid).answer);
});
await test("all write paths restricted", async () => {
  for (const auth of [guest, student]) {
    for (const op of [
      "status",
      "config",
      "student-key",
      "people",
      "reset",
      "sent",
      "message",
      "restore",
      "check",
      "key",
    ])
      await call(auth, op, {}, 403);
    for (const op of ["export/item", "backup"])
      await call(auth, op, undefined, 403);
    for (const payload of [
      item,
      { kind: "person", name: "B" },
      { ...report, id: iid },
    ])
      await call(auth, "save", [payload], 403);
  }
  await call(guest, "save", [{ kind: "lost" }], 403);
});
await test("cross-workspace session and owner isolation", async () => {
  const x = await create();
  await call({ ...x, token: admin.token }, "state", undefined, 401);
  await call(x, "save", [{ ...item, photos: [await photo(x)] }], 404);
});
await test("guest cannot read admin media via analyze or attach it to a report", async () => {
  await call(guest, "analyze", { photos: [img] }, 404);
  await call(guest, "save", [report], 404);
});
await test("student loss is linked only to own belongings", async () => {
  await call(
    other,
    "save",
    [{ kind: "lost", item: iid, title: "bottle" }],
    403,
  );
  await call(student, "save", [
    { kind: "lost", owner: sam, item: iid, title: "bottle" },
  ]);
  assert.equal((await docs()).find((x) => x.kind === "lost").owner, alex);
});
await test("guest similarity result is anonymous", async () => {
  const receipt = await call(guest, "save", [
    { ...report, photos: [await photo(guest)], status: "Returned", link: iid },
  ]);
  assert.ok(receipt.score > 0);
  assert.deepEqual(Object.keys(receipt).sort(), ["likely", "receipt", "score"]);
});
const find = (await docs()).find((x) => x.kind === "found");
const status = (status, data = {}, code = 200) =>
  call(admin, "status", { ids: [find.id], status, ...data }, code);
await test("verified pickup and receipt with linked report closure", async () => {
  assert.equal(find.status, "Unclaimed");
  assert.ok(!find.link);
  await status("On hold", { link: iid });
  const audit = { returned_to: "Alex", proof: true };
  await status("Returned", audit, 422);
  await call(admin, "check", { id: find.id, reply: "no" });
  await status("Returned", audit, 422);
  await call(admin, "check", { id: find.id, reply: "Green tape" });
  await status("Returned", audit);
  await status("Returned", audit, 422);
  assert.equal(
    (await docs()).find((x) => x.kind === "handover").verified_by,
    "Anita",
  );
  assert.equal((await docs()).find((x) => x.kind === "lost").status, "Closed");
});
await test("reissue revokes old key and sessions", async () => {
  await issue(alex);
  await call(student, "state", undefined, 401);
  await call(admin, "login", { role: "student", pass: key }, 403);
});
await test("manual preferences, export and restore without credentials", async () => {
  await call(admin, "config", { config: { ...config, name: "Changed" } });
  assert.equal((await read(admin)).c.name, "Changed");
  const backup = await call(admin, "backup");
  assert.ok(!JSON.stringify(backup).includes(admin.pass));
  const fresh = await create();
  await call(fresh, "restore", backup);
  await call(fresh, "restore", backup, 422);
  await call(fresh, "media/" + img);
  assert.match(await (await call(fresh, "export/item")).text(), /Blue bottle/);
});
await test("ties never count as confident", () =>
  assert.equal(rank(item, [item, item])[0].confident, false));
await test("workspace deletion removes records, files, accounts and sessions", async () => {
  await call(admin, "reset", { confirm: admin.w });
  for (const table of ["docs", "files", "rooms", "accounts", "sessions"])
    assert.equal(
      sql("select count(*) n from " + table + " where w=?", admin.w)[0].n,
      0,
    );
});
await test("converted guest find is assigned exactly once", async () => {
  const a = await create();
  const [owner] = await call(a, "people", [{ name: "Jamie" }]);
  const path = await photo(a);
  const r = { kind: "item", owner, photos: [path], title: "Bottle" };
  await call(a, "save", [r]);
  const [source] = await call(a, "save", [
    { kind: "found", title: "Notebook", photos: [path] },
  ]);
  const [registered] = await call(a, "save", [
    { ...r, title: "Notebook", source },
  ]);
  await call(a, "save", [{ ...r, title: "Notebook", source }], 422);
  const records = (await read(a)).records;
  assert.equal(records.find((x) => x.id === source).link, registered);
  assert.equal(records.filter((x) => x.kind === "item").length, 2);
});
await test("manual pickup requires explicit proof", async () => {
  const a = await create();
  const [owner] = await call(a, "people", [{ name: "Casey" }]);
  const photos = [await photo(a)];
  await call(a, "save", [{ kind: "item", owner, photos, title: "Case" }]);
  const ids = await call(a, "save", [{ kind: "found", title: "Case", photos }]);
  const action = { ids, status: "Returned", returned_to: "Casey" };
  await call(a, "status", action, 422);
  await call(a, "status", { ...action, proof: true });
});
await test("a scanned label selects its exact code", () => {
  const rows = rank({ notes: "Label LF-1234" }, [
    { id: "A", code: "LF-123" },
    { id: "B", code: "LF-1234" },
  ]);
  assert.equal(rows[0].id, "B");
  assert.equal(rows[0].score, 1);
});
await test("missing key keeps manual saves available", async () => {
  const a = await create();
  assert.equal((await read(a)).live, false);
  await call(a, "analyze", { photos: [await photo(a)] }, 503);
  const msg = await call(a, "message", {
    language: "en",
    text: "Come to the desk.",
  });
  await call(a, "sent", { id: msg.id });
  assert.ok((await read(a)).records.find((r) => r.id === msg.id).sent);
});
