import { useState, useRef, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  ScanLine,
  Backpack,
  MessagesSquare,
  Settings,
  Search,
  MapPin,
  ShieldCheck,
  Clock3,
  CircleCheck,
  IndianRupee,
  X,
  ChevronRight,
  SlidersHorizontal,
  PackageSearch,
  Scan,
  ArrowUpRight,
} from "lucide-react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import {
  api,
  ago,
  owner,
  statuses,
  type State,
  type Actions,
  type Found,
} from "./model";
import { Campus } from "./common";
import { ScanPage, Report, Inspector, Messages, LostForm } from "./reports";
import { Registry, Enroll, StudentForm, ItemInfo, Tags } from "./registry";
const pages = [
  ["Home", House],
  ["Scan Item", ScanLine],
  ["Belongings", Backpack],
  ["Messages", MessagesSquare],
] as const;
const titles: Record<string, string> = {
  search: "Quick search",
  settings: "Settings & inspector",
  report: "Found item",
  lost: "Report lost",
  enroll: "Register item",
  batch: "Desk scan",
  student: "Add students",
  item: "Registered item",
  tags: "Print QR tags",
};
function App() {
  const [data, setData] = useState<State>(),
    [page, setPage] = useState("Home"),
    [zone, setZone] = useState(""),
    [panel, setPanel] = useState(""),
    [key, setKey] = useState(""),
    [message, setMessage] = useState(""),
    [student, filterStudent] = useState(0),
    [failed, fail] = useState(false);
  const timer = useRef(0);
  async function refresh() {
    setData(await api<State>("state"));
    fail(false);
  }
  function show(name: string, id = "") {
    setKey(id);
    setPanel(name);
  }
  function go(name: string) {
    show("");
    setPage(name);
    window.scrollTo(0, 0);
  }
  function notify(s: string) {
    setMessage(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(""), 4200);
  }
  useEffect(() => {
    refresh().catch(() => fail(true));
    const tag = new URLSearchParams(location.search).get("item");
    if (tag)
      api("items/by-code/" + encodeURIComponent(tag))
        .then((r) => show("item", r.code))
        .catch(() => notify("Tag not found. Check the school and code."));
    const poll = setInterval(() => {
      if (!document.hidden)
        refresh().catch(() => notify("Reconnecting to the school desk…"));
    }, 45000);
    function keyboard(e: KeyboardEvent) {
      if (
        (e.key === "/" &&
          !["INPUT", "TEXTAREA", "SELECT"].includes(
            (e.target as Element).tagName,
          )) ||
        ((e.ctrlKey || e.metaKey) && e.key === "k")
      ) {
        e.preventDefault();
        show("search");
      }
      if (e.key === "Escape") show("");
    }
    window.addEventListener("keydown", keyboard);
    return () => {
      clearInterval(poll);
      window.removeEventListener("keydown", keyboard);
    };
  }, []);
  if (!data)
    return (
      <main className="loading">
        {failed ? (
          <button onClick={() => location.reload()}>
            Can’t reach the school desk. Retry
          </button>
        ) : (
          "Opening CampusFind…"
        )}
      </main>
    );
  const a: Actions = {
    data,
    show,
    refresh,
    go,
    notify,
    select: setZone,
    filterStudent,
  };
  const report = data.reports.find((r) => r.code === key),
    item = data.items.find((r) => r.code === key);
  return (
    <>
      <header>
        <div className="bar wrap">
          <button className="brand" onClick={() => go("Home")}>
            <img src="/mark.svg" alt="" />
            CampusFind
          </button>
          <nav>
            {pages.map(([name, Icon]) => (
              <button
                key={name}
                aria-current={page === name ? "page" : undefined}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="row tools">
            <button
              className="search"
              onClick={() => show("search")}
              aria-label="Search"
            >
              <Search />
              <span>Search</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="icon"
              aria-label="Settings"
              onClick={() => show("settings")}
            >
              <Settings />
            </button>
            <div className="avatar" title="School office">
              SO
            </div>
          </div>
        </div>
      </header>
      <main className="wrap">
        {page === "Home" ? (
          <Home
            a={a}
            zone={zone}
            highlight={panel === "report" ? report?.zone : undefined}
          />
        ) : page === "Scan Item" ? (
          <ScanPage a={a} initial={zone} />
        ) : page === "Belongings" ? (
          <Registry a={a} student={student} />
        ) : (
          <Messages a={a} focus={panel ? "" : key} />
        )}
        <footer>
          <button className="link" onClick={() => show("settings")}>
            <i className={"dot " + (data.live ? "green" : "")} />
            {data.live ? "Sarvam AI enabled" : "Local CLIP · Sarvam off"}
            <ArrowUpRight />
          </button>
          {(data.students.some((s) => s.sample) ||
            data.reports.some((r) => r.sample)) && (
            <span>Includes sample data</span>
          )}
        </footer>
      </main>
      {panel && (
        <Drawer
          key={panel + key}
          title={titles[panel]}
          close={() => show("")}
          wide={panel === "batch" || panel === "tags"}
        >
          {panel === "search" ? (
            <Quick a={a} />
          ) : panel === "settings" ? (
            <Inspector a={a} />
          ) : panel === "report" && report ? (
            <Report a={a} report={report} />
          ) : panel === "lost" ? (
            <LostForm a={a} />
          ) : panel === "student" ? (
            <StudentForm a={a} />
          ) : panel === "batch" || panel === "enroll" ? (
            <Enroll a={a} batch={panel === "batch"} initial={student} />
          ) : panel === "tags" ? (
            <Tags a={a} student={student} code={key} />
          ) : panel === "item" && item ? (
            <ItemInfo a={a} item={item} />
          ) : (
            <p>Refresh the desk to see this record.</p>
          )}
        </Drawer>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
function Drawer({
  title,
  children,
  close,
  wide,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide: boolean;
}) {
  const drawer = useRef<HTMLElement>(null);
  useEffect(() => {
    const focus = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    const el = drawer.current!;
    (
      el.querySelector<HTMLElement>(".quick input") ||
      el.querySelector("button")
    )?.focus();
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const targets = [
        ...el.querySelectorAll<HTMLElement>(
          "a,button:not(:disabled),input:not([hidden]),select,textarea,audio,summary",
        ),
      ].filter((x) => x.offsetWidth);
      const start = targets[0],
        end = targets.at(-1);
      if (e.shiftKey && document.activeElement === start) {
        e.preventDefault();
        end?.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        start.focus();
      }
    }
    el.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = "";
      el.removeEventListener("keydown", trap);
      focus?.focus();
    };
  }, []);
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <aside
        ref={drawer}
        className={wide ? "wide" : ""}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row drawerhead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="drawerbody">{children}</div>
      </aside>
    </div>
  );
}
function Home({
  a,
  zone,
  highlight,
}: {
  a: Actions;
  zone: string;
  highlight?: string;
}) {
  const { data, go, show, select } = a,
    [status, filter] = useState(""),
    [preview, hover] = useState("");
  const list = data.reports.filter(
    (r) => (!zone || r.zone === zone) && (!status || r.status === status),
  );
  const returned = data.reports.filter((r) => r.status === "returned");
  const metrics = [
    [ShieldCheck, data.items.length, "Protected items"],
    [
      Clock3,
      data.reports.filter((r) => r.status === "matched_hold").length,
      "Waiting pickup",
    ],
    [CircleCheck, returned.length, "Returned"],
    [
      IndianRupee,
      "₹" +
        returned
          .reduce(
            (v, r) =>
              v +
              (data.items.find((i) => i.code === r.item)?.profile.value || 0),
            0,
          )
          .toLocaleString("en-IN"),
      "Saved for families",
    ],
  ] as const;
  return (
    <>
      <div className="row title">
        <h1>
          Lost &amp; found<span className="period">.</span>
        </h1>
        <div className="row actions">
          <button onClick={() => show("lost")}>
            <PackageSearch />
            Report Lost
          </button>
          <button className="primary" onClick={() => go("Scan Item")}>
            <Scan />
            Scan Found Item
          </button>
        </div>
      </div>
      <div className="metrics">
        {metrics.map(([Icon, n, s]) => (
          <div key={s}>
            <Icon />
            <strong>{n}</strong>
            <span>{s}</span>
          </div>
        ))}
      </div>
      <div className="home">
        <Campus
          data={data}
          zone={highlight || zone}
          select={(z) => {
            select(z);
            filter("");
          }}
        />
        <section className="shelf">
          <div className="row">
            <h2>
              Found items <small>{list.length}</small>
            </h2>
            <label className="filter">
              <SlidersHorizontal />
              {statuses[status as keyof typeof statuses] || "All statuses"}
              <select
                aria-label="Filter status"
                value={status}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All statuses</option>
                {Object.entries(statuses).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {zone && (
            <button className="small chip" onClick={() => select("")}>
              {zone}
              <X />
            </button>
          )}
          <div className="shelfgrid" onMouseLeave={() => hover("")}>
            {list.map((r) => (
              <button
                className={"photo " + (preview === r.code ? "preview" : "")}
                key={r.code}
                onMouseEnter={() => hover(r.code)}
                onClick={() => show("report", r.code)}
              >
                <div>
                  <img src={r.photo} alt="" />
                  <Status r={r} />
                </div>
                <strong>{r.profile.title}</strong>
                <span>
                  <MapPin />
                  {r.zone}
                  <i /> {ago(r.created)}
                </span>
              </button>
            ))}
          </div>
          {!list.length && (
            <p>
              No items here yet.{" "}
              <button
                className="link"
                onClick={() => {
                  filter("");
                  select("");
                }}
              >
                Clear filters
              </button>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
function Status({ r }: { r: Found }) {
  return (
    <span className={"status " + r.status}>
      <i />
      {statuses[r.status]}
    </span>
  );
}
function Quick({ a }: { a: Actions }) {
  const [q, set] = useState("");
  const results: [string, () => void][] = [];
  pages.forEach(([name]) => results.push([name, () => a.go(name)]));
  a.data.zones.forEach((z) =>
    results.push([
      z,
      () => {
        a.go("Home");
        a.select(z);
      },
    ]),
  );
  a.data.students.forEach((s) =>
    results.push([
      s.name + " · " + s.grade,
      () => {
        a.go("Belongings");
        a.filterStudent(s.id);
      },
    ]),
  );
  a.data.items.forEach((i) =>
    results.push([
      i.profile.title + " · " + owner(a.data, i)?.name + " · " + i.code,
      () => a.show("item", i.code),
    ]),
  );
  a.data.reports.forEach((r) =>
    results.push([
      r.profile.title + " · " + r.zone + " · " + r.code,
      () => a.show("report", r.code),
    ]),
  );
  const options = results.filter(([s]) =>
    s.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="quick">
      <input
        ref={(el) => {
          if (el) el.focus();
        }}
        placeholder="Search students, zones, items or codes"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") options[0]?.[1]();
        }}
      />
      {options.map(([s, f]) => (
        <button className="line" key={s} onClick={f}>
          {s}
          <ChevronRight />
        </button>
      ))}
      {!options.length && <p>No results. Check the spelling or item code.</p>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
