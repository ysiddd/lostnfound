import Papa from "papaparse";
import { useState } from "react";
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
  download,
  request,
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
            if (f)
              task.run(async () =>
                set(
                  Papa.parse<Row>(await f.text(), {
                    header: true,
                    skipEmptyLines: true,
                  }).data,
                ),
              );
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
    [changes, rename] = useState<string[][]>([]),
    [info, note] = useState(""),
    task = useTask();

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
      <small>
        When enabled, photos, item descriptions and voice notes are processed by
        Sarvam.
      </small>
      <div className="actions row">
        <button
          disabled={task.busy}
          onClick={() =>
            task.run(async () => {
              await api("key", {});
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
      Restore v2 backup here (empty workspace only)
      <input
        type="file"
        accept=".json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            task.run(async () =>
              a
                .post("restore", JSON.parse(await f.text()))
                .then(() => window.location.reload()),
            );
        }}
      />
    </label>
  );
  function finish() {
    task.run(async () => {
      await a.post("config", { config: c, renames: changes });
      rename([]);
      a.notify("Settings saved");
    });
  }
  function exportFile(route: string, name: string) {
    task.run(async () => download(await (await request(route)).blob(), name));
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
                <button
                  key={x}
                  onClick={() => exportFile("export/" + x, x + ".csv")}
                >
                  Export{" "}
                  {x === "item"
                    ? "registry"
                    : x === "found"
                      ? "found items"
                      : "handover history"}{" "}
                  CSV
                </button>
              ))}
              <button onClick={() => exportFile("backup", "foundry.json")}>
                Download full JSON backup
              </button>
              <small>
                Includes private details and media. Keep this file secure.
              </small>
              {restore}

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
                Delete this workspace
              </button>
            </div>
          </details>
        </div>
      </div>
    );
  return null;
}
