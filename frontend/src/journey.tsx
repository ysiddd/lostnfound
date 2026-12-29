import { useState, useEffect } from "react";
import { ArrowRight, Check, KeyRound, Plus, X } from "lucide-react";
import { Action, Drop, Media, useTask, Voice } from "./common";
import { Field, Roster } from "./setup";
import { Pass } from "./start";
import { api, params, upload, request, languages, type Row } from "./model";
export function Student({ a, r }: { a: Row; r: Row }) {
  const [pass, set] = useState(""),
    task = useTask();
  return (
    <div className="stack">
      <button
        disabled={task.busy}
        onClick={() =>
          task.run(async () => {
            if (
              confirm(
                "Issue a private sign-in key for " +
                  r.name +
                  "? This replaces any previous key and signs them out.",
              )
            )
              set((await api("student-key", { id: r.id })).pass);
          })
        }
      >
        <KeyRound />
        Issue student key
      </button>
      {pass && <Pass pass={pass} name={r.name} />}
      {task.issue}
      <h3>{r.name}’s belongings</h3>
      {a
        .all("item")
        .filter((x: Row) => x.owner === r.id)
        .map((x: Row) => (
          <button
            className="route"
            key={x.id}
            onClick={() => a.show("detail", x.id)}
          >
            <Media id={x.photo} />
            {x.title} · {x.code}
          </button>
        ))}
      <button className="primary" onClick={() => a.show("item", r.id)}>
        Register a belonging
      </button>
    </div>
  );
}
async function crop(path: string, box: number[]) {
  const blob = await (await request("media/" + path)).blob(),
    img = await createImageBitmap(blob);
  const [x, y, w, h] = box.map(
    (v, i) => (v * (i % 2 ? img.height : img.width)) / 100,
  );
  if (
    w < 3 ||
    h < 3 ||
    x < 0 ||
    y < 0 ||
    x + w > img.width + 1 ||
    y + h > img.height + 1
  )
    throw Error("Keep each crop inside the picture.");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, x, y, w, h, 0, 0, w, h);
  img.close();
  const cut = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.85),
  );
  return (await upload(new File([cut], "cut.jpg", { type: "image/jpeg" })))
    .path;
}
export function Journey({
  a,
  mode,
  record,
}: {
  a: Row;
  mode: string;
  record?: Row;
}) {
  const edit = mode === "edit",
    batch = mode === "batch",
    convert = mode === "convert",
    admin = a.role === "admin",
    guest = a.role === "guest";
  const kind = edit ? record!.kind : batch || convert ? "item" : mode;
  const item = kind === "item",
    person = kind === "person",
    found = kind === "found",
    lost = kind === "lost";
  const people: Row[] = a.all("person"),
    existing = lost && record?.kind === "item";
  const initial: Row = edit
    ? record!
    : convert || existing
      ? {
          title: record!.title,
          photos: record!.photos,
          category: record!.category,
          brand: record!.brand,
          color: record!.color,
          marks: record!.marks,
          tags: record!.tags,
          label: record!.label,
          ...(convert
            ? { source: record!.id }
            : { item: record!.id, owner: record!.owner }),
        }
      : {
          owner: record?.kind === "person" ? record.id : "",
          photos: [],
          language: a.c.language || "en",
          notes:
            found && params.get("item") ? "Label " + params.get("item") : "",
        };
  const [r, set] = useState<Row>(initial),
    [step, next] = useState(0),
    [rows, roster] = useState<Row[]>([]),
    [boxes, update] = useState<Row[]>([]),
    [result, finish] = useState<Row>(),
    [hint, note] = useState(""),
    [query, search] = useState(""),
    [pending, busy] = useState(false),
    [analyzed, remember] = useState(""),
    task = useTask();
  const photos: string[] = r.photos || [];
  const steps: string[] = person
    ? ["name", "contact"]
    : existing
      ? ["place", "notes", "review"]
      : [
          ...((item || lost) && admin ? ["owner"] : []),
          "photos",
          batch ? "boxes" : "details",
          ...(!item ? ["place"] : []),
          ...(found && admin ? ["storage"] : []),
          "notes",
          "review",
        ];
  const stage = steps[step];
  const headings: Row = {
    owner: item ? "Whose things are these?" : "Who lost it?",
    name: "Who are we adding?",
    contact: "How can we reach them?",
    photos: found
      ? "What did you find?"
      : lost
        ? "Have a photo of it?"
        : batch
          ? "Lay the items side by side."
          : "Show it from every side.",
    details: "Does this look right?",
    boxes: "Check each crop.",
    place: found ? "Where did you find it?" : "Where was it last seen?",
    storage: "Where is it stored now?",
    notes: "Anything else to add?",
    review: "Ready to save?",
  };
  const change = (k: string, v: any) => set({ ...r, [k]: v });
  const f = (k: string, label: string, t = "text") => (
    <Field r={r} set={set} k={k} label={label} type={t} />
  );
  const options = (k: string, arr: string[]) => (
    <div className="row actions">
      {arr.map((x) => (
        <button
          key={x}
          className={r[k] === x ? "selected small" : "small"}
          onClick={() => change(k, x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
  const peopleShown = people.filter((x) =>
    [x.name, x.group].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, result]);
  if (!people.length && admin && (item || lost))
    return (
      <section className="walk stack">
        <h1>Add a student first.</h1>
        <button onClick={() => a.show("person")}>Add a student</button>
      </section>
    );
  if (!a.ready && !person && !item)
    return (
      <section className="walk stack">
        <h1>Start with the register.</h1>
        <button onClick={() => a.show("item")}>Register a belonging</button>
      </section>
    );
  async function identify() {
    let guess: Row[] = [];
    if (a.live && photos.length) {
      try {
        guess = await api("analyze", { photos, batch });
        remember(photos.join(","));
        note("Sarvam suggested these details. Correct anything it missed.");
      } catch {
        note(
          "Photo analysis unavailable. Fill in what you know or go back to retry.",
        );
      }
    } else note("Enter what you know. You can leave optional details blank.");
    if (batch) {
      update(
        guess.length
          ? guess.map((x) => ({
              ...x,
              box: x.box?.length === 4 ? x.box : [0, 0, 100, 100],
            }))
          : Array.from({ length: 6 }, (_, i) => ({
              box: [((i % 3) * 100) / 3, Math.floor(i / 3) * 50, 100 / 3, 50],
            })),
      );
    } else if (guess[0]) {
      const merged = { ...r };
      for (const k of [
        "title",
        "brand",
        "category",
        "color",
        "label",
        "marks",
        "tags",
        "question",
      ])
        if (!merged[k]) merged[k] = guess[0][k];
      set(merged);
    }
  }
  function proceed() {
    task.run(async () => {
      if (
        stage === "photos" &&
        !edit &&
        !convert &&
        (!analyzed || analyzed !== photos.join(","))
      )
        await identify();
      if (step < steps.length - 1) {
        next(step + 1);
        return;
      }
      const data = batch
        ? await Promise.all(
            boxes.map(async (x) => ({
              ...r,
              ...x,
              kind,
              photos: [await crop(photos[0], x.box)],
            })),
          )
        : [{ ...r, kind }];
      const reply = await a.post("save", data);
      if (admin) finish({ ids: reply });
      else finish(reply);
    });
  }
  if (result) {
    const saved = admin ? a.find(result.ids[0]) : null;
    return (
      <section className="walk stack">
        <Check className="tick" />
        <h1>
          {edit
            ? "Changes saved."
            : person
              ? "Student added."
              : item
                ? "Registered."
                : found
                  ? "Find recorded."
                  : "Report saved."}
        </h1>
        {person ? (
          <Student a={a} r={saved} />
        ) : item ? (
          <>
            <p>
              {saved.name} · {result.ids.length} saved · {saved.code}
            </p>
            <button className="primary" onClick={() => a.print(result.ids)}>
              Print QR labels
            </button>
            <button onClick={() => a.show("item", saved.owner)}>
              Register another for {saved.name}
            </button>
          </>
        ) : (
          <>
            <h2>
              {saved?.matches?.[0]?.score || result.score
                ? Math.round(
                    100 * (saved?.matches?.[0]?.score || result.score),
                  ) + "% similarity"
                : "No close match yet"}
            </h2>
            <p>
              {admin
                ? "Compare the evidence before confirming an owner."
                : "Reference " +
                  result.receipt +
                  ". Only your admin can confirm ownership."}{" "}
              {found &&
                !admin &&
                "Please give the item to the teacher or front desk."}
            </p>
            {admin && (
              <>
                <button
                  className="primary"
                  onClick={() => a.show("detail", saved.id)}
                >
                  Review matches
                </button>
                {found && !saved.link && (
                  <button onClick={() => a.show("convert", saved.id)}>
                    Register as a new belonging
                  </button>
                )}
              </>
            )}
          </>
        )}
        <button className="link" onClick={guest ? a.logout : a.close}>
          Done
        </button>
      </section>
    );
  }
  const disabled =
    task.busy ||
    pending ||
    (stage === "name" && !r.name?.trim()) ||
    (stage === "owner" && !r.owner) ||
    (stage === "photos" && !lost && !photos.length) ||
    (stage === "details" && !r.title?.trim()) ||
    (stage === "boxes" &&
      (!boxes.length || boxes.some((x) => !x.title?.trim())));
  return (
    <section className="walk stack">
      <div className="row">
        <small>
          {a.c.name} ·{" "}
          {person
            ? "New student"
            : item
              ? "Register"
              : found
                ? "Found"
                : "Lost"}{" "}
          · {step + 1} / {steps.length}
        </small>
        <button className="link" onClick={guest ? a.logout : a.close}>
          Cancel
        </button>
      </div>
      <div className="steps">
        {steps.map((k, i) => (
          <i key={k} className={i <= step ? "done" : ""} />
        ))}
      </div>
      <div className="stack scene" key={stage}>
        <h1>{headings[stage]}</h1>
        {stage === "name" && (
          <>
            {f("name", a.c.person + " name")}
            {!edit && (
              <details>
                <summary>Import a list instead</summary>
                <Roster rows={rows} set={roster} />
                <button
                  disabled={task.busy || !rows.some((x) => x.name?.trim())}
                  onClick={() =>
                    task.run(async () => {
                      await a.post("people", rows);
                      a.go(3);
                      a.notify("Roster imported. Open People to issue keys.");
                    })
                  }
                >
                  Import names
                </button>
              </details>
            )}
          </>
        )}
        {stage === "contact" && (
          <>
            <p>Optional · You can add this later.</p>
            {f("group", a.c.group)}
            {f("contact", a.c.contact + " details")}
            <Field
              r={r}
              set={set}
              label="Preferred language"
              k="language"
              options={Object.keys(languages)}
            />
          </>
        )}
        {stage === "owner" && (
          <>
            <input
              placeholder="Search the roster"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="roster">
              {peopleShown.map((p) => (
                <button
                  className="route"
                  key={p.id}
                  onClick={() => {
                    change("owner", p.id);
                    next(step + 1);
                  }}
                >
                  {p.name}{" "}
                  <small>
                    {p.group} · {p.id.slice(-4)}
                  </small>
                  {r.owner === p.id ? <Check /> : <ArrowRight />}
                </button>
              ))}
            </div>
            <button className="link" onClick={() => a.show("person")}>
              + Add a student
            </button>
          </>
        )}
        {stage === "photos" && (
          <>
            <p>
              {batch
                ? "Use one overhead photo."
                : lost
                  ? "Optional. A previous photo can help."
                  : "Add a front view, a back view and a close-up of any labels. Up to six photos."}{" "}
              {a.live &&
                "Sarvam will analyze the photos when you continue. Keep faces out of the frame."}
            </p>
            <div className="angles">
              {photos.map((x, i) => (
                <button
                  key={x}
                  onClick={() =>
                    change(
                      "photos",
                      photos.filter((_, n) => n !== i),
                    )
                  }
                  aria-label="Remove angle"
                >
                  <Media id={x} />
                  <X />
                </button>
              ))}
            </div>
            {photos.length < (batch ? 1 : 6) && (
              <Drop
                multi={!batch}
                onBusy={busy}
                onFiles={(paths) => {
                  if (paths.length + photos.length > 6) {
                    a.notify("Choose up to six photos in total.");
                    return;
                  }
                  change("photos", [...photos, ...paths]);
                }}
              />
            )}
          </>
        )}
        {stage === "boxes" && (
          <>
            <p>{hint}</p>
            <div className="desk">
              <Media id={photos[0]} />
              {boxes.map(({ box: b }, i) => (
                <button
                  key={i}
                  style={{
                    left: b[0] + "%",
                    top: b[1] + "%",
                    width: b[2] + "%",
                    height: b[3] + "%",
                  }}
                  onClick={() => document.getElementById("crop" + i)?.focus()}
                >
                  <span>{i + 1}</span>
                </button>
              ))}
            </div>
            {boxes.map((x, i) => {
              const mod = (data: Row) =>
                update(boxes.map((v, n) => (n === i ? { ...x, ...data } : v)));
              return (
                <div key={i}>
                  <div className="row">
                    {i + 1}
                    <input
                      id={"crop" + i}
                      placeholder="Item name"
                      value={x.title || ""}
                      onChange={(e) => mod({ title: e.target.value })}
                    />
                    <button
                      onClick={() => update(boxes.filter((_, n) => n !== i))}
                    >
                      Remove
                    </button>
                  </div>
                  <details>
                    <summary>Adjust box & description</summary>
                    {["Left", "Top", "Width", "Height"].map((l, j) => (
                      <label key={j}>
                        {l} %
                        <input
                          type="number"
                          value={x.box[j]}
                          onChange={(e) =>
                            mod({
                              box: x.box.map((v: number, k: number) =>
                                k === j ? +e.target.value : v,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                    {[
                      "color",
                      "category",
                      "tags",
                      "marks",
                      "brand",
                      "label",
                    ].map((k) => (
                      <Field key={k} k={k} r={x} set={mod} label={k} />
                    ))}
                  </details>
                </div>
              );
            })}
            <button
              disabled={boxes.length >= 12}
              onClick={() => update([...boxes, { box: [0, 0, 30, 30] }])}
            >
              Add box
            </button>
          </>
        )}
        {stage === "details" && (
          <>
            <p>{hint}</p>
            <div className="angles">
              {photos.map((k) => (
                <Media id={k} key={k} />
              ))}
            </div>
            {f("title", "Item name")}
            <div className="pair">
              {f("category", "Category")}
              {f("color", "Colour")}
            </div>
            {f("tags", "Tags")}
            {f("marks", "Identifying marks")}
            <details>
              <summary>Brand, label and handwriting</summary>
              {f("brand", "Brand")}
              {f("label", "Label text")}
              {a.live && photos.length > 0 && (
                <button
                  disabled={task.busy}
                  onClick={() =>
                    task.run(async () =>
                      change(
                        "label",
                        (await api("analyze", { photos, ocr: true }))[0].label,
                      ),
                    )
                  }
                >
                  Read label
                </button>
              )}
            </details>
          </>
        )}
        {(stage === "place" || stage === "storage") && (
          <>
            {stage === "place" ? (
              <>
                {f("location", "Location (optional)")}
                {options("location", admin ? a.active("locations") : [])}
              </>
            ) : (
              <>
                {f("stored_at", "Storage spot (optional)")}
                {options("stored_at", a.active("bins"))}
                {f("finder", "Found by")}
              </>
            )}
          </>
        )}
        {stage === "notes" && (
          <>
            <textarea
              aria-label="Notes"
              placeholder="Optional notes, clues or a label code…"
              value={r.notes || ""}
              onChange={(e) => change("notes", e.target.value)}
            />
            {a.live && <Voice live onText={(text) => change("notes", text)} />}
            {admin && (
              <details>
                <summary>Private ownership question</summary>
                {f("question", "Question")}
                {f(
                  "answer",
                  r.private ? "Replace answer" : "Private answer",
                  "password",
                )}
              </details>
            )}
            {item && !batch && (
              <details>
                <summary>Label ID · generated automatically</summary>
                {f("code", "Custom ID")}
              </details>
            )}
          </>
        )}
        {stage === "review" && (
          <>
            <div className="angles">
              {photos.map((k) => (
                <Media key={k} id={k} />
              ))}
            </div>
            <h2>{batch ? boxes.map((x) => x.title).join(", ") : r.title}</h2>
            <p>
              {[
                a.find(r.owner)?.name,
                r.category,
                r.color,
                r.tags,
                r.marks,
                r.location,
                r.stored_at,
                r.notes,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {!item && (
              <p>
                {a.live
                  ? "Sarvam will compare the photos and clues against possible matches."
                  : "We’ll compare the details against saved records."}
              </p>
            )}
          </>
        )}
      </div>
      {task.issue}
      <div className="guidefoot row">
        <button
          className="link"
          disabled={task.busy || pending}
          onClick={() => (step ? next(step - 1) : guest ? a.logout : a.close)}
        >
          {step ? "← Back" : "Cancel"}
        </button>
        <Action busy={task.busy} click={proceed} disabled={disabled}>
          {step === steps.length - 1
            ? person
              ? "Save student"
              : item
                ? "Save to register"
                : "Submit & compare"
            : stage === "photos" && photos.length && a.live && !edit
              ? "Identify with AI"
              : "Continue"}{" "}
          <ArrowRight />
        </Action>
      </div>
    </section>
  );
}
