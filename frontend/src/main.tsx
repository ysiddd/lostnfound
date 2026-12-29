import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  PackageSearch,
  Search,
  BookOpen,
  MessageCircle,
  Settings,
  Plus,
  Image,
  ArrowRight,
  ChevronRight,
  Printer,
} from "lucide-react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import {
  api,
  media,
  root,
  date,
  wid,
  useSpace,
  defaults,
  type Row,
} from "./model";
import { Home, Welcome, Pickup } from "./start";
import { Drawer } from "./common";
import { Setup } from "./setup";
import { Form, Detail, Messages } from "./forms";
const pages = [
  "Home",
  "Found Items",
  "Lost Reports",
  "Belongings",
  "Messages",
  "Settings",
];
const icons = [
  LayoutDashboard,
  PackageSearch,
  Search,
  BookOpen,
  MessageCircle,
  Settings,
];
const titles: Record<string, string> = {
  pickup: "Return an item",
  return: "Return an item",
  found: "Log a found item",
  lost: "Report a lost item",
  item: "Register a belonging",
  person: "Add people",
  detail: "Details",
  edit: "Edit details",
  search: "Quick search",
  print: "Print labels",
  batch: "Desk scan",
};
const open = (r: Row) => ["Unclaimed", "On hold"].includes(r.status);
const contains = (r: Row, q: string) =>
  Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase());
const photo = (r: Row) =>
  r.photo ? <img src={media(r.photo)} alt="" /> : <Image />;
function App() {
  const [locked, setLocked] = useState(false);
  const [user, setUser] = useState("");
  const [spaces, store] = useState<Row[]>([]),
    [state, load] = useState<Row>({ records: [] }),
    [ready, done] = useState(false),
    [page, nav] = useState(0),
    [panel, drawer] = useState(""),
    [id, focus] = useState(""),
    [notice, tell] = useState(""),
    [location, filter] = useState(""),
    [tags, print] = useState<string[]>([]),
    [to, send] = useState(""),
    [q, type] = useState("");
  const [hits, results] = useState<string[] | null>(null);
  useEffect(() => {
    results(null);
    if (!q || panel !== "search") return;
    let active = true;
    const timer = setTimeout(
      () =>
        api("search?q=" + encodeURIComponent(q))
          .then((ids) => {
            if (active) results(ids);
          })
          .catch(() => {}),
      130,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, panel]);
  const c = spaces.find((x) => x.id === wid);
  function notify(msg: string) {
    tell(msg);
    setTimeout(() => tell(""), 3200);
  }
  function show(p: string, k = "") {
    drawer(p);
    focus(k);
    type("");
  }
  function go(p: number, l = "") {
    nav(p);
    filter(l);
    send("");
    show("");
    window.scrollTo(0, 0);
  }
  function switchTo(k: string) {
    window.location.assign(window.location.pathname + "?workspace=" + k);
  }
  async function refresh() {
    const spaces: Row[] = await api("/workspaces");
    store(spaces);
    if (spaces.some((x) => x.id === wid)) load(await api("state"));
    done(true);
  }
  async function post(route: string, body: any) {
    try {
      const res = await api(route, body);
      await refresh();
      notify("Saved");
      return res;
    } catch (e) {
      notify((e as Error).message);
      throw e;
    }
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    useSpace(params.get("workspace") ?? "");
    api("/session")
      .then(async (session) => {
        setLocked(session.locked);
        if (!session.name) {
          done(true);
          return;
        }
        setUser(session.name);
        await refresh();
        if (params.has("item"))
          show(
            "detail",
            (
              await api(
                "items/by-code/" + encodeURIComponent(params.get("item")!),
              )
            ).id,
          );
      })
      .catch((e) => {
        done(true);
        notify(e.message);
      });
    function keyboard(e: KeyboardEvent) {
      if (e.key === "Escape") show("");
      if (
        (e.key === "/" &&
          !["INPUT", "SELECT", "TEXTAREA"].includes(
            (e.target as Element).tagName,
          )) ||
        ((e.metaKey || e.ctrlKey) && e.key === "k")
      ) {
        e.preventDefault();
        show("search");
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);
  const all = (kind: string): Row[] =>
      state.records.filter((x: Row) => x.kind === kind),
    find = (k: string) => state.records.find((x: Row) => x.id === k),
    r = find(id);
  async function demo() {
    const existing = spaces.find((s) => s.demo);
    switchTo(
      existing?.id ||
        (await api("/workspaces", {
          config: { ...defaults("Club"), name: "Demo Workspace", demo: true },
        })),
    );
  }
  const a: Row = {
    ...state,
    locked,
    user,
    logout: async () => {
      await api("/logout", {});

      window.location.assign("/");
    },
    c,
    spaces,
    switchTo,
    show,
    go,
    all,
    find,
    notify,
    post,
    refresh,
    demo,
    close: () => show(""),
    reset: async () => {
      await api("reset", { confirm: wid });
      switchTo("");
    },
    copy: async (s: string) => {
      try {
        await navigator.clipboard.writeText(s);
        notify("Copied");
      } catch {
        prompt("Copy this text", s);
      }
    },
    print: (ids: string[]) => {
      print(ids);
      show("print");
    },
    message: (id: string) => {
      go(4);
      send(id);
    },
    active: (k: string) =>
      c![k].filter((v: string) => !c!.archived[k]?.includes(v)),
    aging: (x: Row) =>
      x.status === "Unclaimed" &&
      Date.now() / 1000 - x.created > 86400 * c!.days,
  };
  if (!ready) return <div className="loading">Opening Foundry…</div>;
  const actions = (k: string) => (
    <button
      key={k}
      className={k === "found" || page !== 0 ? "primary" : ""}
      onClick={() => show(k)}
    >
      <Plus />
      {titles[k]}
    </button>
  );
  return (
    <>
      {!user ||
      (!c &&
        spaces.length > 0 &&
        !new URLSearchParams(window.location.search).has("workspace")) ? (
        <Welcome a={a} />
      ) : !c ? (
        <Setup a={a} />
      ) : (
        <div className="shell">
          <div className="rail">
            <button className="brand" onClick={() => go(0)}>
              <img src="/mark.svg" alt="" />
              Foundry
            </button>
            <div className="workspace">
              <b style={{ background: c.color }}>
                {c.name.slice(0, 2).toUpperCase()}
              </b>
              <select
                aria-label="Workspace"
                value={wid}
                onChange={(e) => switchTo(e.target.value)}
              >
                {spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                <option value="">+ New workspace</option>
              </select>
            </div>
            <nav>
              {pages.map((p, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={p}
                    aria-current={page === i ? "page" : undefined}
                    onClick={() => go(i)}
                  >
                    <Icon />
                    {p}
                  </button>
                );
              })}
            </nav>
            <button
              className="icon"
              aria-label="Search"
              onClick={() => show("search")}
            >
              <Search />
            </button>
            <button className="link signout" onClick={a.logout}>
              Sign out
            </button>
          </div>
          <main className="board">
            {page !== 0 && (
              <div className="row title">
                <h1>
                  {pages[page]}
                  <span className="period">.</span>
                </h1>
                <div className="row actions">
                  {page <= 3
                    ? actions(["", "found", "lost", "item"][page])
                    : null}
                </div>
              </div>
            )}
            {page === 0 ? (
              <Home a={{ ...a, overview: <Overview a={a} /> }} />
            ) : page <= 3 ? (
              <Collection
                key={page + location}
                a={a}
                initial={location}
                page={page}
              />
            ) : page === 4 ? (
              <Messages key={to} a={a} start={to} />
            ) : (
              <Setup a={a} edit />
            )}
            <button className="link mode" onClick={() => go(5)}>
              <i className={"dot " + (a.live ? "green" : "")} />
              {a.live ? "Sarvam Connected" : "Manual / Offline Mode"}
            </button>
          </main>
          {panel && (
            <Drawer
              key={panel + id}
              title={titles[panel]}
              close={a.close}
              wide={["print", "batch"].includes(panel)}
            >
              {panel === "pickup" ? (
                <Pickup a={a} />
              ) : panel === "search" ? (
                <div className="quick">
                  <input
                    placeholder="Search by name, tag ID or description"
                    value={q}
                    onChange={(e) => type(e.target.value)}
                  />
                  {state.records
                    .filter(
                      (x: Row) =>
                        ["person", "lost", "found", "item"].includes(x.kind) &&
                        (hits ? hits.includes(x.id) : contains(x, q)),
                    )
                    .map((x: Row) => (
                      <button
                        className="line"
                        key={x.id}
                        onClick={() => show("detail", x.id)}
                      >
                        {x.title || x.name} · {x.code || x.kind}
                        <ChevronRight />
                      </button>
                    ))}
                </div>
              ) : panel === "print" ? (
                <div className="stack">
                  <button onClick={() => window.print()}>Print sheet</button>
                  <div className="tags">
                    {tags.map((k) => (
                      <div key={k}>
                        <img src={root() + "qr/" + find(k).code} />
                        <b>{c.name}</b>
                        <small>{find(k).code}</small>
                      </div>
                    ))}
                  </div>
                </div>
              ) : panel === "detail" || panel === "return" ? (
                <Detail a={{ ...a, returning: panel === "return" }} r={r} />
              ) : (
                <Form
                  a={a}
                  kind={
                    panel === "edit"
                      ? r.kind
                      : panel === "batch"
                        ? "item"
                        : panel
                  }
                  old={r}
                  batch={panel === "batch"}
                />
              )}
            </Drawer>
          )}
        </div>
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
    [
      "Est. value returned",
      a.c.currency +
        returned.reduce((n, r) => n + Number(r.value || 0), 0).toLocaleString(),
    ],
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
          <button onClick={a.demo}>Try Demo Workspace</button>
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
