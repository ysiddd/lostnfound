import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, Printer, Image, Search, Menu } from "lucide-react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import "./book.css";
import { api, wid, params, forget, entry, date, type Row } from "./model";
import { Home, Welcome, Pickup, Brand } from "./start";
import { Media, Drawer, QR } from "./common";
import { Setup } from "./setup";
import { Detail, Messages } from "./forms";
import { Journey } from "./journey";
const pages = [
  "Home",
  "Found items",
  "Lost reports",
  "Belongings",
  "Messages",
  "Settings",
];
const titles: Row = {
  found: "Log a find",
  lost: "Report a loss",
  item: "Register a belonging",
  convert: "New belonging",
  person: "Add student",
  detail: "Details",
  mine: "My belonging",
  pickup: "Pickup",
  return: "Return",
  print: "Print labels",
  edit: "Edit",
  search: "Search",
  batch: "Desk scan",
};
const open = (r: Row) => ["Unclaimed", "On hold"].includes(r.status);
const contains = (r: Row, q: string) =>
  Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase());
const photo = (r: Row) =>
  r.photo ? <Media id={r.photo} alt={r.title} /> : <Image />;
function App() {
  const [state, load] = useState<Row>({ records: [] }),
    [page, nav] = useState(0),
    [panel, drawer] = useState(""),
    [serial, bump] = useState(0),
    [id, focus] = useState(""),
    [notice, tell] = useState(""),
    [location, filter] = useState(""),
    [tags, print] = useState<string[]>([]),
    [to, send] = useState(""),
    [q, type] = useState(""),
    [menu, toggle] = useState(false),
    [loading, wait] = useState(
      !!(wid && wid === sessionStorage.room && sessionStorage.access),
    );
  function show(p: string, k = "") {
    bump((x) => x + 1);
    drawer(p);
    focus(k);
    type("");
    toggle(false);
    window.scrollTo(0, 0);
  }
  function go(p: number, l = "") {
    nav(p);
    filter(l);
    send("");
    show("");
  }
  function notify(s: string) {
    tell(s);
    setTimeout(() => tell(""), 3400);
  }
  async function refresh() {
    const data = await api("state");
    load(data);
    return data;
  }
  async function enter() {
    try {
      const data = await refresh();
      history.replaceState(null, "", entry());
      if (params.get("item")) {
        const item = data.records.find(
          (x: Row) => x.kind === "item" && x.code === params.get("item"),
        );
        if (item) show(data.role === "admin" ? "detail" : "mine", item.id);
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (loading) enter();
  }, []);
  const admin = state.role === "admin",
    guest = state.role === "guest",
    c = state.c;
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (panel && e.key === "Escape") show("");
      if (
        admin &&
        !panel &&
        ((e.key === "/" &&
          !["INPUT", "TEXTAREA", "SELECT"].includes(
            (e.target as Element).tagName,
          )) ||
          ((e.metaKey || e.ctrlKey) && e.key === "k"))
      ) {
        e.preventDefault();
        show("search");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [admin, panel]);
  useEffect(() => {
    if (!c || panel || guest || page !== 0) return;
    const sync = () => {
      if (document.visibilityState === "visible") refresh().catch(() => {});
    };
    const interval = setInterval(sync, 45000);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", sync);
    };
  }, [!!c, panel, guest, page]);
  const all = (k: string): Row[] =>
      state.records.filter((x: Row) => x.kind === k),
    find = (k: string) => state.records.find((x: Row) => x.id === k),
    r = find(id);
  const a: Row = {
    ...state,
    all,
    find,
    go,
    show,
    refresh,
    notify,
    close: () => show(""),
    logout: async () => {
      try {
        await api("logout", {});
      } finally {
        forget();
      }
    },
    post: async (route: string, data: any) => {
      const res = await api(route, data);
      await refresh();
      return res;
    },
    copy: async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        notify("Copied");
      } catch {
        prompt("Copy", text);
      }
    },
    reset: async () => {
      await api("reset", { confirm: wid });
      forget();
    },
    active: (k: string) =>
      c[k].filter((x: string) => !c.archived[k]?.includes(x)),
    aging: (x: Row) =>
      x.status === "Unclaimed" &&
      Date.now() / 1000 - x.created > 86400 * c.days,
    message: (k: string) => {
      go(4);
      send(k);
    },
    print: (ids: string[]) => {
      print(ids);
      show("print");
    },
  };
  if (loading) return <p className="loading">Opening your workspace…</p>;
  const flow = [
    "found",
    "item",
    "convert",
    "person",
    "lost",
    "edit",
    "batch",
  ].includes(panel);
  const action = ["", "found", "lost", "item"][page];
  return (
    <>
      {!c ? (
        <Welcome enter={enter} />
      ) : (
        <main className="book">
          <header className="mast">
            <button onClick={() => go(0)} className="brand">
              <img src="./mark.svg" alt="" />
              Foundry
            </button>
            <button
              className="link room"
              onClick={() => a.copy(entry())}
              title="Copy workspace link"
            >
              {wid} · Copy link
            </button>
            <div className="spacer" />
            {admin && (
              <>
                <button
                  className="icon"
                  aria-label="Search"
                  onClick={() => show("search")}
                >
                  <Search />
                </button>
                <button className="link" onClick={() => toggle(!menu)}>
                  <Menu />
                  Menu
                </button>
              </>
            )}
            <button className="link" onClick={a.logout}>
              Sign out
            </button>
          </header>
          {menu && admin && (
            <div className="directory">
              {pages.map((p, i) => (
                <button className="route" key={p} onClick={() => go(i)}>
                  {p}
                  <ArrowRight />
                </button>
              ))}
              <button className="route" onClick={() => a.show("person")}>
                Add student <ArrowRight />
              </button>
            </div>
          )}
          {guest || flow ? (
            <Journey
              key={serial}
              a={a}
              mode={guest ? "found" : panel}
              record={r}
            />
          ) : (
            <>
              {page > 0 && (
                <>
                  <button className="link back" onClick={() => go(0)}>
                    ← Home
                  </button>
                  <div className="row title">
                    <h1>{pages[page]}</h1>
                    {action && (action === "item" || a.ready) && (
                      <button className="primary" onClick={() => show(action)}>
                        {titles[action]}
                      </button>
                    )}
                  </div>
                </>
              )}
              {!page ? (
                <Home
                  a={{ ...a, overview: admin ? <Overview a={a} /> : null }}
                />
              ) : page <= 3 ? (
                <Collection
                  key={page + location}
                  a={a}
                  page={page}
                  initial={location}
                />
              ) : page === 4 ? (
                <Messages key={to} a={a} start={to} />
              ) : (
                <Setup a={a} edit />
              )}
              {admin && (
                <footer>
                  <button className="link" onClick={() => go(3)}>
                    Belongings & people
                  </button>
                  <button className="link" onClick={() => go(5)}>
                    {state.live ? "Sarvam connected" : "Manual mode"}
                  </button>
                  <button
                    className="link"
                    onClick={() =>
                      refresh()
                        .then(() => notify("Up to date"))
                        .catch((e) => notify(e.message))
                    }
                  >
                    Refresh
                  </button>
                </footer>
              )}
              {panel && (
                <Drawer
                  key={serial}
                  title={titles[panel]}
                  close={a.close}
                  wide={panel === "print"}
                >
                  {panel === "pickup" ? (
                    <Pickup a={a} />
                  ) : panel === "search" ? (
                    <div className="quick">
                      <input
                        placeholder="Item, name or label"
                        value={q}
                        onChange={(e) => type(e.target.value)}
                      />
                      {state.records
                        .filter(
                          (x: Row) =>
                            ["person", "item", "lost", "found"].includes(
                              x.kind,
                            ) && contains(x, q),
                        )
                        .map((x: Row) => (
                          <button
                            className="line"
                            key={x.id}
                            onClick={() => show("detail", x.id)}
                          >
                            {photo(x)}
                            {x.title || x.name} · {x.kind}
                          </button>
                        ))}
                    </div>
                  ) : panel === "print" ? (
                    <div className="stack">
                      <button onClick={() => window.print()}>
                        Print sheet
                      </button>
                      <div className="tags">
                        {tags.map((k) => (
                          <div key={k}>
                            <QR code={find(k).code} />
                            <b>{c.name}</b>
                            <small>{find(k).code}</small>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : panel === "mine" ? (
                    <div className="stack">
                      <h2>{r.title}</h2>
                      <div className="angles">
                        {r.photos.map((x: string) => (
                          <Media id={x} key={x} />
                        ))}
                      </div>
                      <p>
                        {r.code} · {r.category} · {r.color}
                      </p>
                      <button
                        className="primary"
                        onClick={() => show("lost", r.id)}
                      >
                        Report this missing
                      </button>
                    </div>
                  ) : (
                    <Detail a={{ ...a, returning: panel === "return" }} r={r} />
                  )}
                </Drawer>
              )}
            </>
          )}
        </main>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
function Overview({ a }: { a: Row }) {
  const found: Row[] = a.all("found"),
    pending = found.filter(open),
    lost = a.all("lost").filter((r: Row) => r.status === "Open"),
    returned = found.filter((x) => x.status === "Returned"),
    old = pending.filter(a.aging);
  const metrics = [
    ["Open found items", pending.length],
    ["Active lost reports", lost.length],
    ["Returned", returned.length],
    ["Unclaimed > " + a.c.days + " days", old.length],
  ];
  const queue = [
    ...pending.filter(
      (x) => x.status === "On hold" || a.aging(x) || x.matches?.length,
    ),
    ...lost.filter((x: Row) => x.matches.length),
  ];
  const events = a.records
    .filter((x: Row) => x.kind !== "trace")
    .sort((x: Row, y: Row) => (y.sent || y.created) - (x.sent || x.created));
  return (
    <div className="stack">
      <div className="stats">
        {metrics.map(([l, n]) => (
          <div key={l}>
            <strong>{n}</strong>
            <small>{l}</small>
          </div>
        ))}
      </div>
      {!found.length && (
        <div className="paper row actions">
          <h3>Your found shelf is empty</h3>
          <button onClick={() => a.show("found")}>Log your first item</button>
        </div>
      )}
      <div className="overview">
        <div className="stack">
          <section className="paper">
            <div className="row">
              <h2>Needs attention</h2>
              <button className="link" onClick={() => a.go(1)}>
                All finds <ArrowRight />
              </button>
            </div>
            {!queue.length && (
              <p className="empty">No pickups or overdue items yet.</p>
            )}
            {queue.map((r) => (
              <button
                className="line"
                key={r.id}
                onClick={() => a.show("detail", r.id)}
              >
                {photo(r)}
                <strong>
                  {r.title}
                  <small>
                    {r.location} {r.stored_at && " · " + r.stored_at}
                  </small>
                </strong>
                <span className={"status " + (a.aging(r) ? "unclaimed" : "")}>
                  {a.aging(r)
                    ? "Overdue"
                    : r.status === "On hold"
                      ? "Pickup"
                      : "Review"}
                </span>
              </button>
            ))}
          </section>
          <section className="paper stack">
            <h2>{a.c.place}</h2>
            {!a.active("locations").length && (
              <button onClick={() => a.go(5)}>Add locations</button>
            )}
            {a.active("locations").map((l: string) => {
              const n = pending.filter((r) => r.location === l).length;
              return (
                <button
                  key={l}
                  className="breakdown"
                  onClick={() => a.go(1, l)}
                >
                  {l}
                  <progress value={n} max={pending.length || 1} />
                  {n}
                </button>
              );
            })}
          </section>
        </div>
        <section className="paper stack">
          <h2>Recent activity</h2>
          {!events.length && <p>New reports and handovers will appear here.</p>}
          {events.slice(0, 9).map((r: Row) => (
            <div className="event" key={r.id}>
              <b>
                {
                  (
                    {
                      message: r.sent ? "Message sent" : "Draft prepared",
                      person: a.c.person + " added",
                      item: "Registered",
                      lost: "Reported lost",
                      found: "Found",
                      handover: "Returned",
                    } as Row
                  )[r.kind]
                }{" "}
                {r.title || r.name}
              </b>
              <small>{date(r.sent || r.created)}</small>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
function Collection({
  a,
  initial,
  page,
}: {
  a: Row;
  initial: string;
  page: number;
}) {
  const [people, toggle] = useState(false),
    [table, list] = useState(false),
    [filters, set] = useState<Row>({ location: initial }),
    [ids, select] = useState<string[]>([]);
  const kind = people ? "person" : ["", "found", "lost", "item"][page],
    all: Row[] = a.all(kind);
  const rows = all.filter((r) =>
    Object.entries(filters).every(
      ([k, v]) =>
        !v ||
        (k === "q"
          ? contains(r, v)
          : k === "from"
            ? r.created >= +new Date(v + "T00:00") / 1000
            : k === "to"
              ? r.created < +new Date(v + "T00:00") / 1000 + 86400
              : v === "Overdue"
                ? a.aging(r)
                : r[k] === v),
    ),
  );
  const picked = rows.filter((x) => ids.includes(x.id)).map((x) => x.id);
  function status(status: string, keys = picked) {
    if (status !== "Unclaimed")
      keys = keys.filter((id) => a.find(id).status !== "Returned");
    if (!keys.length) {
      a.notify("Reopen returned items before changing status.");
      return;
    }
    a.post("status", { status, ids: keys })
      .then(() => select([]))
      .catch(() => {});
  }
  function props(k: string) {
    return {
      value: filters[k] || "",
      onChange: (e: any) => set({ ...filters, [k]: e.target.value }),
    };
  }
  return (
    <div className="stack">
      {page === 3 && (
        <div className="row actions">
          <div className="seg">
            {["Belongings", "People"].map((x, i) => (
              <button
                key={x}
                className={people === !!i ? "active" : ""}
                onClick={() => {
                  toggle(!!i);
                  set({});
                }}
              >
                {x}
              </button>
            ))}
          </div>
          <button onClick={() => a.show("person")}>Add people</button>
          <button onClick={() => a.show("batch")}>Desk scan</button>
        </div>
      )}
      <div className="row">
        <input
          className="find"
          placeholder="Search names, items or labels"
          {...props("q")}
        />
        <button onClick={() => list(!table)}>
          {table ? "Show photos" : "Show list"}
        </button>
      </div>
      <details>
        <summary>
          Filters and group actions{" "}
          {picked.length ? " · " + picked.length + " selected" : ""}
        </summary>
        <div className="filters">
          {!people &&
            ["location", "category", ...(page !== 3 ? ["status"] : [])].map(
              (k) => (
                <select key={k} aria-label={k} {...props(k)}>
                  <option value="">All · {k}</option>
                  {[
                    ...new Set([
                      ...all.map((x) => x[k]).filter(Boolean),
                      ...(k === "status" && page === 1 ? ["Overdue"] : []),
                    ]),
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ),
            )}
          {page === 1 && (
            <>
              {["from", "to"].map((k) => (
                <label key={k}>
                  {k}
                  <input type="date" {...props(k)} />
                </label>
              ))}
            </>
          )}
          <button onClick={() => set({})}>Clear</button>
        </div>
        {(kind === "found" || kind === "item") && (
          <div className="row actions">
            <button
              className="small"
              onClick={() =>
                select(
                  picked.length === rows.length ? [] : rows.map((x) => x.id),
                )
              }
            >
              {picked.length ? "Selected " + picked.length : "Select all"}
            </button>
            {page === 3 ? (
              <button
                disabled={!rows.length}
                onClick={() =>
                  a.print(picked.length ? picked : rows.map((x) => x.id))
                }
              >
                <Printer />
                Print labels
              </button>
            ) : (
              <>
                {["On hold", "Archived", "Donated", "Unclaimed"].map((x) => (
                  <button
                    className="small"
                    disabled={!picked.length}
                    key={x}
                    onClick={() => status(x)}
                  >
                    {x === "Unclaimed" ? "Reopen" : x}
                  </button>
                ))}
                <button
                  className="small"
                  disabled={!rows.some(a.aging)}
                  onClick={() => {
                    if (confirm("Archive overdue items in this view?"))
                      status(
                        "Archived",
                        rows.filter(a.aging).map((r) => r.id),
                      );
                  }}
                >
                  Archive overdue
                </button>
              </>
            )}
          </div>
        )}
      </details>
      {!rows.length && (
        <div className="empty">
          <p>No results. Clear filters or add a record.</p>
          <button onClick={() => a.show(kind)}>{titles[kind]}</button>
        </div>
      )}
      <div className={table || people ? "list" : "grid"}>
        {rows.map((r) => (
          <div className="record" key={r.id}>
            {["item", "found"].includes(kind) && (
              <input
                type="checkbox"
                aria-label={"Select " + r.title}
                checked={ids.includes(r.id)}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...ids, r.id]
                      : ids.filter((k) => k !== r.id),
                  )
                }
              />
            )}
            <button
              className={table || people ? "line" : "photo"}
              onClick={() => a.show("detail", r.id)}
            >
              {!people && <div>{photo(r)}</div>}
              <strong>{r.title || r.name}</strong>
              <span>
                {[r.code, r.name, r.location, r.stored_at, r.group]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <small>
                {r.status} {date(r.created)}
              </small>
            </button>
            {r.matches?.length > 0 && (
              <button
                className="link suggestion"
                onClick={() => a.show("detail", r.id)}
              >
                {a.find(r.matches[0].id)?.photo &&
                  photo(a.find(r.matches[0].id))}
                {r.matches[0].confident ? "Likely match" : "Review"} ·{" "}
                {a.find(r.matches[0].id)?.title}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
