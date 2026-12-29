import { useState } from "react";
import {
  Plus,
  ScanLine,
  UserPlus,
  Printer,
  LayoutGrid,
  List,
  Trash2,
  Download,
} from "lucide-react";
import {
  api,
  owner,
  upload,
  type Profile,
  type Actions,
  type Item,
} from "./model";
import { Drop, Zone, Language, useTask, Action } from "./common";
export function Registry({ a, student }: { a: Actions; student: number }) {
  const [q, set] = useState(""),
    [table, toggle] = useState(false);
  const items = a.data.items.filter(
    (i) =>
      (!student || i.student === student) &&
      [
        i.code,
        i.profile.title,
        i.profile.brand,
        i.profile.label,
        owner(a.data, i)?.name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="row title">
        <h1>Belongings</h1>
        <div className="row actions">
          <button onClick={() => a.show("student")}>
            <UserPlus />
            Add students
          </button>
          <button disabled={!items.length} onClick={() => a.show("tags")}>
            <Printer />
            Print tags
          </button>
          <button onClick={() => a.show("batch")}>
            <ScanLine />
            Desk scan
          </button>
          <button className="primary" onClick={() => a.show("enroll")}>
            <Plus />
            Register item
          </button>
        </div>
      </div>
      <div className="row">
        <input
          className="find"
          placeholder="Find a belonging, student or code"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <div className="seg">
          <button
            className={table ? "" : "active"}
            aria-label="Grid view"
            onClick={() => toggle(false)}
          >
            <LayoutGrid />
          </button>
          <button
            className={table ? "active" : ""}
            aria-label="List view"
            onClick={() => toggle(true)}
          >
            <List />
          </button>
        </div>
      </div>
      <div className="chips">
        <button
          className={!student ? "chosen" : ""}
          onClick={() => a.filterStudent(0)}
        >
          All students
        </button>
        {a.data.students.map((s) => (
          <button
            key={s.id}
            className={s.id === student ? "chosen" : ""}
            onClick={() => a.filterStudent(s.id)}
          >
            {s.name} · {s.grade}
          </button>
        ))}
      </div>
      <div className={table ? "list" : "grid"}>
        {items.map((i) => (
          <button
            className={table ? "line" : "photo"}
            key={i.code}
            onClick={() => a.show("item", i.code)}
          >
            <div>
              <img src={i.views[0].crop} alt="" />
            </div>
            <strong>{i.profile.title}</strong>
            <span>
              {owner(a.data, i)?.name} · {owner(a.data, i)?.grade}
            </span>
            {table && <small>{i.code}</small>}
          </button>
        ))}
      </div>
      {!items.length && (
        <div className="empty">
          No belongings here yet. Add a student or register an item.
        </div>
      )}
    </>
  );
}
export function Enroll({
  a,
  batch,
  initial,
}: {
  a: Actions;
  batch: boolean;
  initial: number;
}) {
  const [student, pick] = useState(initial || a.data.students[0]?.id),
    [zone, select] = useState(
      a.data.students.find((s) => s.id === student)?.wing || a.data.zones[0],
    );
  const [paths, set] = useState<string[]>([]),
    [items, edit] = useState<Profile[]>([]),
    [index, choose] = useState(0),
    [source, label] = useState(""),
    task = useTask();
  function analyze(paths: string[]) {
    set(paths);
    edit([]);
    choose(0);
    task.run(async () => {
      const r = await api("analyze", { path: paths[0], batch });
      edit(r.items);
      label(r.source);
    });
  }
  function change(part: Partial<Profile>) {
    edit(items.map((i, n) => (n === index ? { ...i, ...part } : i)));
  }
  const current = items[index];
  if (!a.data.students.length)
    return (
      <button onClick={() => a.show("student")}>Add the first student</button>
    );
  return (
    <div className="stack">
      <div className="pair">
        <label>
          Assign to
          <select
            value={student}
            onChange={(e) => {
              pick(+e.target.value);
              select(
                a.data.students.find((s) => s.id === +e.target.value)!.wing,
              );
            }}
          >
            {a.data.students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.grade}
              </option>
            ))}
          </select>
        </label>
        <label>
          Usual zone
          <Zone data={a.data} value={zone} onChange={select} />
        </label>
      </div>
      {!items.length ? (
        <>
          <p>
            {batch
              ? a.data.live
                ? "Lay 4–8 belongings apart and take a photo from directly above."
                : "Local CLIP uses a 3 × 2 grid. Place one object per cell and adjust the boxes."
              : "Start with the front. Add a back view and a label close-up if available."}
          </p>
          {!task.busy ? (
            <>
              <Drop onFiles={analyze} multi={!batch} />
              <button
                onClick={() =>
                  analyze([batch ? "/samples/desk.jpg" : "/samples/00.jpg"])
                }
              >
                {batch ? "Try sample desk" : "Try sample bottle"}
              </button>
            </>
          ) : (
            <div className="selectedphoto scanning">
              <img src={paths[0]} alt="Analyzing" />
            </div>
          )}
        </>
      ) : (
        <>
          <div className="row">
            <small>
              {source} · {items.length} {items.length === 1 ? "item" : "items"}
            </small>
            <button className="link" onClick={() => edit([])}>
              Change photo
            </button>
          </div>
          <div className="desk">
            <img src={paths[0]} alt="Original photo" />
            {items.map((p, i) => (
              <button
                key={i}
                aria-label={"Edit " + p.title}
                className={index === i ? "current" : ""}
                style={{
                  left: p.box[0] + "%",
                  top: p.box[1] + "%",
                  width: p.box[2] + "%",
                  height: p.box[3] + "%",
                }}
                onClick={() => choose(i)}
              >
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
          {batch && (
            <div className="thumbs">
              {items.map((p, i) => (
                <button
                  className={index === i ? "chosen" : ""}
                  key={i}
                  onClick={() => choose(i)}
                >
                  <div
                    style={{
                      backgroundImage: "url(" + paths[0] + ")",
                      backgroundSize:
                        10000 / p.box[2] + "% " + 10000 / p.box[3] + "%",
                      backgroundPosition:
                        (100 * p.box[0]) / (100 - p.box[2] || 1) +
                        "% " +
                        (100 * p.box[1]) / (100 - p.box[3] || 1) +
                        "%",
                    }}
                  />
                  {p.title}
                </button>
              ))}
            </div>
          )}
          <div className="row">
            <h3>Review item {index + 1}</h3>
            {batch && (
              <div className="row">
                <button
                  className="small"
                  disabled={items.length === 8}
                  onClick={() => {
                    choose(items.length);
                    edit([
                      ...items,
                      {
                        title: "",
                        category: "",
                        marks: "",
                        brand: "",
                        label: "",
                        material: "",
                        condition: "",
                        colors: "",
                        box: [25, 25, 30, 30],
                        value: 0,
                        facts: "",
                      },
                    ]);
                  }}
                >
                  Add box
                </button>
                <button
                  className="icon"
                  aria-label="Remove item"
                  onClick={() => {
                    edit(items.filter((_, i) => i !== index));
                    choose(0);
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            )}
          </div>
          <details>
            <summary>Adjust crop</summary>
            <div className="pair">
              {["Left", "Top", "Width", "Height"].map((k, i) => (
                <label key={k}>
                  {k} %
                  <input
                    type="number"
                    min={i < 2 ? 0 : 2}
                    max="100"
                    value={+current.box[i].toFixed(1)}
                    onChange={(e) =>
                      change({
                        box: current.box.map((x, n) =>
                          n === i ? +e.target.value : x,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <div className="pair">
            {(
              [
                ["title", "Item name"],
                ["category", "Category"],
                ["colors", "Colours"],
                ["brand", "Brand"],
                ["label", "Label text"],
                ["marks", "Visible marks"],
                ["material", "Material"],
                ["value", "Estimated value ₹"],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  value={current[k]}
                  type={k === "value" ? "number" : "text"}
                  onChange={(e) =>
                    change({
                      [k]: k === "value" ? +e.target.value : e.target.value,
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label>
            Private check phrases
            <input
              placeholder="A detail only the owner knows"
              value={current.facts}
              onChange={(e) => change({ facts: e.target.value })}
            />
          </label>
          <small>
            Confirm with the owner. Replace visible clues with hidden details.
            Separate two answers with |.
          </small>
          <Action
            busy={task.busy}
            click={() =>
              task.run(async () => {
                const missing = items.findIndex(
                  (i) => !i.facts.trim() || !i.title.trim(),
                );
                if (missing >= 0) {
                  choose(missing);
                  throw Error(
                    "Add a name and private phrase for item " + (missing + 1),
                  );
                }
                await api("items", { student, zone, paths, items });
                await a.refresh();
                a.filterStudent(student);
                a.show("");
                a.notify(items.length + " registered");
              })
            }
          >
            {batch ? "Save All Items" : "Save item"}
          </Action>
        </>
      )}
      {task.issue}
    </div>
  );
}
export function ItemInfo({ a, item: i }: { a: Actions; item: Item }) {
  const s = owner(a.data, i)!;
  return (
    <div className="stack">
      <h2>{i.profile.title}</h2>
      <p>
        {s.name} · {s.grade} · {i.zone}
      </p>
      <small>
        {i.sample ? "Sample · " : ""}
        {i.code}
      </small>
      {i.views.map((v) => (
        <figure key={v.angle}>
          <img src={v.crop} alt={v.angle} />
          <figcaption>{v.angle}</figcaption>
        </figure>
      ))}
      <p>
        {[
          i.profile.brand,
          i.profile.colors,
          i.profile.material,
          i.profile.marks,
          i.profile.label,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <button onClick={() => a.show("tags", i.code)}>
        <Printer />
        Print this tag
      </button>
    </div>
  );
}
export function Tags({
  a,
  student,
  code,
}: {
  a: Actions;
  student: number;
  code: string;
}) {
  const items = a.data.items.filter((i) =>
    code ? i.code === code : !student || student === i.student,
  );
  return (
    <div className="stack">
      <button className="primary" onClick={() => window.print()}>
        <Printer />
        Print {items.length} tags
      </button>
      <small>Print on A4. Scanning opens the staff desk on this server.</small>
      <div className="tags">
        {items.map((i) => (
          <div key={i.code}>
            <img src={"/api/qr/" + i.code} alt={"QR " + i.code} />
            <b>CampusFind</b>
            <small>{i.code}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
export function StudentForm({ a }: { a: Actions }) {
  const [wing, pick] = useState(a.data.zones[0]),
    [language, lang] = useState("en"),
    task = useTask();
  const template =
    "name,grade,roll,wing,parent,phone,language\nSample Student,7A,1,Middle Wing,Parent,,hi\n";
  async function finish(count: number) {
    await a.refresh();
    a.show("");
    a.notify(count + " student(s) added");
  }
  return (
    <div className="stack">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          task.run(async () =>
            finish(
              (await api("students", { ...values, language, wing })).count,
            ),
          );
        }}
      >
        <label>
          Student name
          <input name="name" required />
        </label>
        <div className="pair">
          <label>
            Class &amp; section
            <input required name="grade" placeholder="7B" />
          </label>
          <label>
            Roll number
            <input name="roll" required />
          </label>
        </div>
        <label>
          Campus wing
          <Zone data={a.data} value={wing} onChange={pick} />
        </label>
        <div className="pair">
          <label>
            Parent name
            <input name="parent" />
          </label>
          <label>
            Phone with country code
            <input type="tel" name="phone" />
          </label>
        </div>
        <label>
          Preferred language
          <Language data={a.data} value={language} onChange={lang} />
        </label>
        <Action busy={task.busy}>Add student</Action>
      </form>
      <hr />
      <h3>Import roster CSV</h3>
      <a
        download="roster.csv"
        href={"data:text/csv;charset=utf-8," + encodeURIComponent(template)}
      >
        <Download />
        Download template
      </a>
      <input
        type="file"
        aria-label="Import roster"
        accept=".csv"
        disabled={task.busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            task.run(async () => finish((await upload(f, "roster")).count));
        }}
      />
      {task.issue}
    </div>
  );
}
