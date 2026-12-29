import { useEffect, useState } from "react";
import {
  School,
  Presentation,
  House,
  Library,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Archive,
  X,
  Pen,
} from "lucide-react";
import {
  api,
  defaults,
  presets,
  languages,
  upload,
  root,
  type Row,
} from "./model";
import { useTask, Action } from "./common";
export function Field({
  r,
  set,
  k,
  label,
  options,
  type = "text",
}: {
  r: Row;
  set: (r: Row) => void;
  k: string;
  label: string;
  options?: string[];
  type?: string;
}) {
  const props = {
    value: r[k] ?? "",
    onChange: (e: any) => set({ ...r, [k]: e.target.value }),
  };
  return (
    <label>
      {label}
      {options ? (
        <select {...props}>
          {options.map((x) => (
            <option key={x} value={x}>
              {k === "language" ? languages[x] : x || "Choose…"}
            </option>
          ))}
        </select>
      ) : (
        <input {...props} type={type} />
      )}
    </label>
  );
}
export function Roster({
  rows,
  set,
}: {
  rows: Row[];
  set: (r: Row[]) => void;
}) {
  const task = useTask();
  return (
    <div className="stack">
      <label>
        Add one name or paste a list, one per line
        <textarea
          value={rows.map((r) => r.name).join("\n")}
          onChange={(e) =>
            set(
              e.target.value
                .split("\n")
                .map((name, i) => ({ ...rows[i], name })),
            )
          }
        />
      </label>
      <a
        href="data:text/csv;charset=utf-8,name%2Cgroup%2Ccontact%2Clanguage%0A"
        download="people.csv"
      >
        Download CSV template
      </a>
      <label>
        Import CSV
        <input
          type="file"
          accept=".csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) task.run(async () => set(await upload(f, "/csv")));
          }}
        />
      </label>
      {task.issue}
      <small>
        {rows.filter((r) => r.name.trim()).length} names ready · Language codes
        include en, hi, mr and ta.
      </small>
    </div>
  );
}
function Lists({
  c,
  set,
  rename,
}: {
  c: Row;
  set: (r: Row) => void;
  rename: (v: string[]) => void;
}) {
  const [list, select] = useState("locations"),
    [text, type] = useState("");
  const values: string[] = c[list],
    hidden: string[] = c.archived[list] || [];
  function save(v: string[], h = hidden) {
    set({ ...c, [list]: v, archived: { ...c.archived, [list]: h } });
  }
  return (
    <div className="stack">
      <div className="seg">
        {["locations", "categories", "bins"].map((x) => (
          <button
            className={list === x ? "active" : ""}
            key={x}
            onClick={() => {
              select(x);
              type("");
            }}
          >
            {x === "bins" ? "Storage bins" : x[0].toUpperCase() + x.slice(1)}
          </button>
        ))}
      </div>
      <div className="row">
        <input
          aria-label="New entry"
          placeholder="Add a name"
          value={text}
          onChange={(e) => type(e.target.value)}
        />
        <button
          disabled={!text.trim() || values.includes(text.trim())}
          onClick={() => {
            save([...values, text.trim()]);
            type("");
          }}
        >
          Add
        </button>
      </div>
      <div>
        {values.map((x, i) => (
          <div key={x} className="row entry">
            <span>
              {x}
              {hidden.includes(x) ? " · archived" : ""}
            </span>
            {[-1, 1].map((n) => (
              <button
                key={n}
                className="icon"
                aria-label={n < 0 ? "Move up" : "Move down"}
                disabled={!values[i + n]}
                onClick={() => {
                  let v = [...values];
                  v.splice(i, 1);
                  v.splice(i + n, 0, x);
                  save(v);
                }}
              >
                {n < 0 ? <ArrowUp /> : <ArrowDown />}
              </button>
            ))}
            <button
              className="icon"
              aria-label="Rename"
              onClick={() => {
                const y = prompt("New name", x)?.trim();
                if (y && !values.includes(y)) {
                  save(
                    values.map((a) => (a === x ? y : a)),
                    hidden.map((a) => (a === x ? y : a)),
                  );
                  rename([
                    {
                      locations: "location",
                      categories: "category",
                      bins: "stored_at",
                    }[list]!,
                    x,
                    y,
                  ]);
                }
              }}
            >
              <Pen />
            </button>
            <button
              className="icon"
              aria-label={hidden.includes(x) ? "Restore" : "Archive"}
              onClick={() =>
                save(
                  values,
                  hidden.includes(x)
                    ? hidden.filter((a) => a !== x)
                    : [...hidden, x],
                )
              }
            >
              <Archive />
            </button>
            <button
              className="icon"
              aria-label="Delete"
              onClick={() =>
                save(
                  values.filter((a) => a !== x),
                  hidden.filter((a) => a !== x),
                )
              }
            >
              <X />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Setup({ a, edit = false }: { a: Row; edit?: boolean }) {
  const [c, set] = useState<Row>(edit ? a.c : defaults("School")),
    [step, next] = useState(0),
    [rows, people] = useState<Row[]>([]),
    [changes, rename] = useState<string[][]>([]),
    [key, type] = useState(""),
    [info, note] = useState(""),
    task = useTask();
  useEffect(() => {
    if (!edit) window.scrollTo(0, 0);
  }, [step, edit]);
  const field = (k: string, l: string, o?: string[], t?: string) => (
    <Field r={c} set={set} k={k} label={l} options={o} type={t} />
  );
  const preset = (
    <div className="presets">
      {Object.entries(presets).map(([p, [label]], i) => {
        const Icon = [School, Presentation, House, Library][i];
        return (
          <button
            key={p}
            className={c.preset === p ? "chosen" : ""}
            onClick={() => {
              const v = defaults(p);
              set(
                edit
                  ? {
                      ...c,
                      preset: p,
                      person: v.person,
                      group: v.group,
                      place: v.place,
                      contact: v.contact,
                    }
                  : {
                      ...v,
                      name: c.name,
                      term: c.term,
                      language: c.language,
                      currency: c.currency,
                      color: c.color,
                    },
              );
              rename([]);
            }}
          >
            <Icon />
            {label}
          </button>
        );
      })}
    </div>
  );
  const identity = (
    <div className="stack">
      {field("name", "Workspace name")}
      <div className="pair">
        {field("term", "Term or year")}
        {field("currency", "Currency symbol")}
        {field("color", "Badge colour", undefined, "color")}
        {field("language", "Default language", Object.keys(languages))}
      </div>
      {edit && (
        <>
          <div className="pair">
            {field("person", "Person label")}
            {field("group", "Group label")}
            {field("place", "Location label")}
            {field("contact", "Contact label")}
          </div>
          {field("days", "Flag unclaimed after (days)", undefined, "number")}
        </>
      )}
    </div>
  );
  const lists = (
    <Lists c={c} set={set} rename={(v) => rename([...changes, v])} />
  );
  const connection = (
    <div className="stack">
      <p>
        {edit && a.live
          ? "Sarvam Connected"
          : "Optional · Use Sarvam for voice, photos, match review and translation."}
      </p>
      <input
        type="password"
        autoComplete="off"
        placeholder="Sarvam API key"
        value={key}
        onChange={(e) => {
          type(e.target.value);
          note("");
        }}
      />
      <small>
        Leave blank to test the server key. Connecting sends relevant input to
        Sarvam for processing.
      </small>
      <div className="actions row">
        <button
          disabled={task.busy}
          onClick={() =>
            task.run(async () => {
              await api(edit ? "key" : "/test", { key });
              note("Connection verified");
              if (edit) await a.refresh();
            })
          }
        >
          Test Connection{edit ? " & enable" : ""}
        </button>
        {edit && a.live && (
          <button onClick={() => a.post("key", { off: true })}>
            Disconnect
          </button>
        )}
      </div>
      {info}
    </div>
  );
  const restore = (
    <label>
      Restore JSON as a new workspace
      <input
        type="file"
        accept=".json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            task.run(async () =>
              a.switchTo(await api("/import", JSON.parse(await f.text()))),
            );
        }}
      />
    </label>
  );
  function finish(connect = false) {
    task.run(async () => {
      const config = { ...c, name: c.name.trim() || "My workspace" };
      if (edit) {
        await a.post("config", { config, renames: changes });
        rename([]);
        return;
      }
      if (connect) await api("/test", { key });
      const id = await api("/workspaces", { config, people: rows });
      if (connect)
        try {
          await api("/w/" + id + "/key", { key });
        } catch {
          alert("Workspace created in manual mode. Retry in Settings.");
        }
      a.switchTo(id);
    });
  }
  if (edit)
    return (
      <div className="compose stack">
        <section className="paper stack">
          <h2>Workspace details</h2>
          <details>
            <summary>Change workspace type</summary>
            {preset}
          </details>
          {identity}
          <details>
            <summary>Locations, categories and storage</summary>
            {lists}
          </details>
          {task.issue}
          <Action busy={task.busy} click={() => finish()}>
            Save settings
          </Action>
        </section>
        <div className="stack">
          <details className="paper">
            <summary>
              Sarvam AI · {a.live ? "Connected" : "Manual mode"}
            </summary>
            {connection}
            {task.issue}
            <details>
              <summary>AI call log</summary>
              {a.all("trace").map((r: Row) => (
                <p key={r.id}>
                  {r.title} · {r.model} · {r.ms} ms · {r.note}
                </p>
              ))}
            </details>
          </details>
          <details className="paper">
            <summary>Data & backups</summary>
            <div className="stack">
              {["item", "found", "handover"].map((x) => (
                <a key={x} href={root() + "export/" + x} download={x + ".csv"}>
                  Export{" "}
                  {x === "item"
                    ? "registry"
                    : x === "found"
                      ? "found items"
                      : "handover history"}{" "}
                  CSV
                </a>
              ))}
              <a href={root() + "backup"} download="foundry.json">
                Download full JSON backup
              </a>
              <small>
                Includes private details and media. Keep this file secure.
              </small>
              {restore}
              <button onClick={a.demo}>Load Demo Workspace</button>
              <button
                className="danger"
                onClick={() => {
                  if (
                    confirm(
                      "Permanently delete " +
                        a.c.name +
                        " and all its records? Export a backup first.",
                    )
                  )
                    a.reset();
                }}
              >
                Clear Demo / Reset Workspace
              </button>
            </div>
          </details>
        </div>
      </div>
    );
  return (
    <main className="setup">
      <div className="row">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Foundry
        </div>
        {a.spaces.length > 0 ? (
          <button onClick={() => window.location.assign("/")}>
            Choose workspace
          </button>
        ) : (
          <button onClick={a.logout}>Sign out</button>
        )}
      </div>
      <div className="welcome">
        <div className="stack intro">
          <img className="drawing" src="/belongings.svg" alt="" />
          <h1>{step < 2 ? "Welcome, " + a.user : "Make it yours"}</h1>
          <p>
            {step < 2
              ? "Choose a space and give it a name. You can change everything later in Settings."
              : "These steps are optional. You can start using your workspace anytime."}
          </p>
          {step === 0 && (
            <button onClick={a.demo}>
              Try Demo Workspace <ArrowRight />
            </button>
          )}
        </div>
        <section className="paper stack">
          <div className="steps">
            {Array.from({ length: step < 2 ? 2 : 3 }, (_, i) => (
              <i
                key={i}
                className={i <= (step < 2 ? step : step - 2) ? "done" : ""}
              />
            ))}
          </div>
          <small>
            {step < 2
              ? "Step " + (step + 1) + " of 2"
              : "Optional setup · " + (step - 1) + " of 3"}
          </small>
          <h2>
            {
              [
                "Where will you use Foundry?",
                "What should we call it?",
                "Choose your locations & labels",
                "Add people (optional)",
                "Connect Sarvam AI (optional)",
              ][step]
            }
          </h2>
          {
            [
              preset,
              field("name", "Workspace name"),
              lists,
              <Roster rows={rows} set={people} />,
              connection,
            ][step]
          }
          {task.issue}
          <div className="row">
            {step > 0 && <button onClick={() => next(step - 1)}>Back</button>}
            <button
              className="primary"
              disabled={task.busy}
              onClick={() =>
                step === 1
                  ? finish()
                  : step === 4
                    ? finish(!!key || !!info)
                    : next(step + 1)
              }
            >
              {step === 4 || step === 1 ? "Create workspace" : "Continue"}
              <ArrowRight />
            </button>
          </div>
          {step === 1 ? (
            <button className="link" onClick={() => next(2)}>
              Customize locations, people and AI first
            </button>
          ) : (
            step >= 2 && (
              <button
                className="link"
                disabled={task.busy}
                onClick={() => finish()}
              >
                Skip remaining steps
              </button>
            )
          )}
          {!step && (
            <details>
              <summary>Restore a backup</summary>
              {restore}
            </details>
          )}
        </section>
      </div>
    </main>
  );
}
