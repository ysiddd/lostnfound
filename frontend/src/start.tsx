import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Plus,
  Search,
  Camera,
  HandHeart,
  BookOpen,
} from "lucide-react";
import { Action, useTask } from "./common";
import { api, media, type Row } from "./model";
function Start({ locked }: { locked: boolean }) {
  const [user, set] = useState(""),
    [password, type] = useState(""),
    task = useTask();
  return (
    <form
      className="paper stack signin"
      onSubmit={(e) => {
        e.preventDefault();
        task.run(async () => {
          await api("/login", { name: user, password });
          if (new URLSearchParams(window.location.search).has("item"))
            window.location.reload();
          else window.location.replace("/");
        });
      }}
    >
      <h2>Let’s get started</h2>
      <label>
        Your name
        <input
          maxLength={64}
          autoComplete="name"
          required
          placeholder="How should we greet you?"
          value={user}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {locked ? (
        <label>
          Staff password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => type(e.target.value)}
          />
        </label>
      ) : (
        <small>
          Your name goes on pickup receipts. Anyone who can reach this site can
          open the workspace.
        </small>
      )}
      {task.issue}
      <Action busy={task.busy} disabled={!user.trim()}>
        {locked ? "Sign in" : "Continue"} <ArrowRight />
      </Action>
    </form>
  );
}
export function Welcome({ a }: { a: Row }) {
  return (
    <main className="setup">
      <div className="row">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Foundry
        </div>
        {a.user && <button onClick={a.logout}>Sign out</button>}
      </div>
      <div className="welcome">
        <div className="intro stack">
          <img className="drawing" src="/belongings.svg" alt="" />
          <h1>{a.user ? "Welcome, " + a.user : "Lost & found"}</h1>
          <p>
            {a.user
              ? "Choose where you’re working today."
              : "Help everyday belongings find their way home."}
          </p>
        </div>
        {a.user ? (
          <section className="paper stack">
            <h2>Choose your workspace</h2>
            {a.spaces.map((s: Row) => (
              <button
                key={s.id}
                className="pickspace"
                onClick={() => a.switchTo(s.id)}
              >
                <b style={{ background: s.color }}>
                  {s.name.slice(0, 2).toUpperCase()}
                </b>
                {s.name} {s.term}
                <ChevronRight />
              </button>
            ))}
            <button onClick={() => a.switchTo("")}>
              <Plus />
              Set up a new workspace
            </button>
            {!a.spaces.some((s: Row) => s.demo) && (
              <button className="link" onClick={a.demo}>
                Try Demo Workspace
              </button>
            )}
          </section>
        ) : (
          <Start locked={a.locked} />
        )}
      </div>
    </main>
  );
}
export function Home({ a }: { a: Row }) {
  const open: Row[] = a
    .all("found")
    .filter((r: Row) => ["On hold", "Unclaimed"].includes(r.status));
  const tasks = [
    [
      "I found something",
      "Take a photo and note where you put it.",
      Camera,
      () => a.show("found"),
    ],
    [
      "Someone lost something",
      "Describe it and check for possible matches.",
      Search,
      () => a.show("lost"),
    ],
    [
      "Return an item",
      "Find it, check ownership and record pickup.",
      HandHeart,
      () => a.show("pickup"),
    ],
    [
      "Register a belonging",
      "Save a name, photo and printable label.",
      BookOpen,
      () => a.show("item"),
    ],
  ] as const;
  return (
    <>
      <section className="hello">
        <div>
          <p>
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1>
            Good{" "}
            {new Date().getHours() < 12
              ? "morning"
              : new Date().getHours() < 17
                ? "afternoon"
                : "evening"}
            , {a.user}
            <span className="period">.</span>
          </h1>
          <h2>What would you like to do?</h2>
        </div>
        <img src="/belongings.svg" alt="" />
      </section>
      <div className="choices">
        {tasks.map(([title, desc, Icon, click]) => (
          <button key={title} onClick={click}>
            <Icon />
            <span>
              <strong>{title}</strong>
              <small>{desc}</small>
            </span>
            <ArrowRight />
          </button>
        ))}
      </div>
      <div className="row shelfTitle">
        <h2>Waiting for pickup</h2>
        <button className="link" onClick={() => a.go(1)}>
          See all finds <ArrowRight />
        </button>
      </div>
      {!open.length ? (
        <p>When you log a find, it will appear here until it goes home.</p>
      ) : (
        <div className="waiting">
          {open
            .sort(
              (x, y) =>
                Number(y.status === "On hold") -
                  Number(x.status === "On hold") || y.created - x.created,
            )
            .slice(0, 4)
            .map((r) => (
              <button key={r.id} onClick={() => a.show("detail", r.id)}>
                {r.photo ? <img src={media(r.photo)} alt="" /> : <Camera />}
                <span>
                  {r.title}
                  <small>
                    {r.stored_at
                      ? "Stored in " + r.stored_at
                      : r.location || r.status}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
        </div>
      )}
      <details className="summary">
        <summary>View activity and totals</summary>
        {a.overview}
      </details>
    </>
  );
}
export function Pickup({ a }: { a: Row }) {
  const [q, set] = useState("");
  const items = a
    .all("found")
    .filter(
      (r: Row) =>
        ["On hold", "Unclaimed"].includes(r.status) &&
        [
          r.title,
          r.location,
          r.stored_at,
          r.name,
          a.find(r.link)?.name,
          a.find(r.link)?.code,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
  return (
    <div className="stack quick">
      <h2>Which item is being collected?</h2>
      <input
        placeholder="Search by item, owner or storage spot"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {items.map((r: Row) => (
        <button
          className="line"
          key={r.id}
          onClick={() => a.show("return", r.id)}
        >
          {r.photo && <img src={media(r.photo)} alt="" />}
          <strong>
            {r.title}
            <small>
              {r.stored_at || r.location} · {a.find(r.link)?.name || r.name}
            </small>
          </strong>
          <ChevronRight />
        </button>
      ))}
      {!items.length && (
        <>
          <p>No open finds match. Check the name or log the item first.</p>
          <button onClick={() => a.show("found")}>Log a found item</button>
        </>
      )}
    </div>
  );
}
