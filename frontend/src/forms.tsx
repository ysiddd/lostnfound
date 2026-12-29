import { useEffect, useState } from "react";
import { api, media, languages, date, root, type Row } from "./model";
import { useTask, Action, Drop, Voice } from "./common";
import { Field, Roster } from "./setup";
export function Form({
  a,
  kind,
  old,
  batch = false,
}: {
  a: Row;
  kind: string;
  old?: Row;
  batch?: boolean;
}) {
  const { c } = a,
    [list, setList] = useState<Row[]>([old || { kind, language: c.language }]),
    [i, pick] = useState(0),
    [rows, people] = useState<Row[]>([]),
    task = useTask(),
    r = list[i],
    set = (x: Row) => setList(list.map((o, n) => (n === i ? x : o)));
  const f = (k: string, l: string, o?: string[], t?: string) => (
    <Field r={r} set={set} k={k} label={l} options={o} type={t} />
  );
  const choose = (k: string, label: string, key: string) => (
    <label>
      {label}
      <input
        list={key}
        value={r[k] || ""}
        onChange={(e) => set({ ...r, [k]: e.target.value })}
      />
      <datalist id={key}>
        {a.active(key).map((x: string) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
    </label>
  );
  function photo(path: string) {
    if (!batch) {
      set({ ...r, photo: path });
      return;
    }
    setList(
      Array.from({ length: 6 }, (_, n) => ({
        kind,
        photo: path,
        language: c.language,
        box: [((n % 3) * 100) / 3, Math.floor(n / 3) * 50, 100 / 3, 50],
      })),
    );
    pick(0);
  }
  function ai(ocr: boolean) {
    task.run(async () => {
      const result = await api("analyze", { photo: r.photo, batch, ocr });
      if (batch && !ocr) {
        pick(0);
        setList(
          result.map((p: Row) => ({
            ...p,
            kind,
            photo: r.photo,
            language: c.language,
          })),
        );
      } else set({ ...r, ...result[0], box: r.box });
    });
  }
  const save = () =>
    task.run(async () => {
      if (batch) {
        const missing = list.findIndex((p) => !p.title?.trim());
        if (missing !== -1) {
          pick(missing);
          throw Error("Enter a title for item " + (missing + 1));
        }
      }
      complete(await a.post("save", list));
    });
  const [step, next] = useState(0),
    [ids, complete] = useState<string[]>([]);
  const person = kind === "person",
    found = kind === "found",
    lost = kind === "lost";
  useEffect(() => {
    document.querySelector("aside")?.scrollTo(0, 0);
  }, [step, ids, i]);
  const name = person ? r.name : r.title;
  const headings = [
    person
      ? "Who are you adding?"
      : batch
        ? "Name each item in the photo"
        : found
          ? "What did you find?"
          : lost
            ? "What went missing?"
            : "What would you like to label?",
    found
      ? "Where did you put it?"
      : lost
        ? "Where was it last seen?"
        : "Who does it belong to?",
    "Does this look right?",
  ];
  const who = (
    <>
      {" "}
      {kind !== "person" && a.all("person").length > 0 && (
        <label>
          Choose from roster
          <select
            value=""
            onChange={(e) => {
              const p = a.find(e.target.value);
              if (p)
                set({
                  ...r,
                  name: p.name,
                  contact: p.contact,
                  language: p.language || c.language,
                  group: p.group,
                });
            }}
          >
            <option value="">Optional</option>
            {a.all("person").map((p: Row) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.group}
              </option>
            ))}
          </select>
        </label>
      )}
      {f(
        "name",
        kind === "found"
          ? "Possible owner"
          : kind === "lost"
            ? "Reported by"
            : c.person + " name",
      )}
      {kind === "person" && f("group", c.group)}
      <div className="pair">
        {f("contact", c.contact + " details")}
        {f("language", "Language", Object.keys(languages))}
      </div>
    </>
  );
  if (ids.length)
    return (
      <div className="stack success">
        <h2>
          {person
            ? "Name saved"
            : batch
              ? ids.length + " belongings registered"
              : name + " saved"}
        </h2>
        <p>
          {found
            ? "It’s on your pickup list. You can check for a matching report now."
            : lost
              ? "You can compare this report with items already found."
              : person
                ? "You can now choose this name when adding an item."
                : "Your labels are ready to print."}
        </p>
        {kind === "item" ? (
          <button className="primary" onClick={() => a.print(ids)}>
            Print labels
          </button>
        ) : (
          !person && (
            <button
              className="primary"
              onClick={() => a.show("detail", ids[0])}
            >
              Check matches
            </button>
          )
        )}
        <button onClick={a.close}>Done</button>
      </div>
    );
  return (
    <div className="stack">
      <Progress
        step={person && step ? 1 : step}
        titles={person ? [headings[0], headings[2]] : headings}
      />
      {step === 0 &&
        (person ? (
          <>
            {who}
            {!old && (
              <details>
                <summary>Import a list instead</summary>{" "}
                <Roster rows={rows} set={people} />
                <button
                  disabled={!rows.length}
                  onClick={() =>
                    task.run(async () => {
                      await a.post("people", rows);
                      a.close();
                    })
                  }
                >
                  Import names
                </button>
              </details>
            )}
          </>
        ) : (
          <>
            <p>
              {batch
                ? "Select each numbered box and give it a name."
                : "Start with a short name. A photo is optional."}
            </p>
            {(!batch || r.photo) &&
              f(
                "title",
                batch ? "Item " + (i + 1) + " of " + list.length : "Item name",
              )}
            {!r.photo ? (
              <>
                <Drop onFiles={(p) => photo(p[0])} />
                {batch && (
                  <button
                    onClick={() =>
                      task.run(async () => {
                        const file = await (
                          await fetch("/examples/desk.jpg")
                        ).blob();
                        const data = new FormData();
                        data.append("file", file, "desk.jpg");
                        photo((await api("photo", data)).path);
                      })
                    }
                  >
                    Try sample desk
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="desk">
                  <img src={media(r.photo)} alt="Uploaded" />
                  {batch &&
                    list.map(({ box: b }, n) => (
                      <button
                        key={n}
                        className={n === i ? "current" : ""}
                        style={{
                          left: b[0] + "%",
                          top: b[1] + "%",
                          width: b[2] + "%",
                          height: b[3] + "%",
                        }}
                        onClick={() => pick(n)}
                      >
                        <span>{n + 1}</span>
                      </button>
                    ))}
                </div>
                <div className="actions row">
                  <button
                    className="small"
                    onClick={() => {
                      pick(0);
                      setList([batch ? { kind } : { ...r, photo: "" }]);
                    }}
                  >
                    Change photo
                  </button>
                  {a.live && (
                    <>
                      <button
                        className="small"
                        disabled={task.busy}
                        onClick={() => ai(false)}
                      >
                        {batch ? "Detect items" : "AI auto-fill"}
                      </button>
                      {!batch && (
                        <button className="small" onClick={() => ai(true)}>
                          Read Label / Handwriting
                        </button>
                      )}
                    </>
                  )}
                </div>
                {batch && (
                  <>
                    <small>
                      Choose a numbered box, adjust the crop and give each item
                      a title.
                    </small>
                    <div className="row actions">
                      <b>
                        Item {i + 1} of {list.length}
                      </b>
                      <button
                        className="small"
                        disabled={list.length >= 12}
                        onClick={() => {
                          pick(list.length);
                          setList([
                            ...list,
                            { kind, photo: r.photo, box: [20, 20, 35, 35] },
                          ]);
                        }}
                      >
                        Add box
                      </button>
                      <button
                        className="small"
                        disabled={list.length === 1}
                        onClick={() => {
                          pick(0);
                          setList(list.filter((_, n) => i !== n));
                        }}
                      >
                        Remove box
                      </button>
                    </div>
                    <div className="pair">
                      {["Left", "Top", "Width", "Height"].map((x, n) => (
                        <label key={x}>
                          {x} %
                          <input
                            type="number"
                            value={+r.box[n].toFixed(1)}
                            onChange={(e) =>
                              set({
                                ...r,
                                box: r.box.map((v: number, k: number) =>
                                  k === n ? +e.target.value : v,
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}

            {(!batch || r.photo) && (
              <details>
                <summary>More details and private question</summary>
                <div className="stack">
                  {" "}
                  <div className="pair">
                    {choose("category", "Category", "categories")}
                    {f("color", "Colour")}
                    {f("brand", "Brand")}
                    {f("label", "Label text")}
                  </div>
                  {f("tags", "Tags & identifying marks")}
                  {kind === "item" &&
                    f("code", "Label ID (blank for automatic)")}
                  {f(
                    "value",
                    "Estimated value (" + c.currency + ")",
                    undefined,
                    "number",
                  )}
                  <label>
                    Notes
                    <textarea
                      value={r.notes || ""}
                      onChange={(e) => set({ ...r, notes: e.target.value })}
                    />
                  </label>
                  {a.live && (
                    <Voice live onText={(s) => set({ ...r, notes: s })} />
                  )}
                  <details>
                    <summary>Private verification detail</summary>
                    {f("question", "Question")}
                    {f(
                      "answer",
                      r.private ? "Replace private answer" : "Private answer",
                      undefined,
                      "password",
                    )}
                  </details>
                </div>
              </details>
            )}
          </>
        ))}
      {step === 1 && (
        <>
          {batch && (
            <p>
              Choose an item to add its owner or location. All details are
              optional.
              <select
                aria-label="Item to edit"
                value={i}
                onChange={(e) => pick(Number(e.target.value))}
              >
                {list.map((x, n) => (
                  <option value={n} key={n}>
                    {n + 1}. {x.title}
                  </option>
                ))}
              </select>
            </p>
          )}
          {choose(
            "location",
            found ? "Found location" : lost ? "Last seen at" : "Usual location",
            "locations",
          )}
          <div className="actions row">
            {a
              .active("locations")
              .slice(0, 5)
              .map((x: string) => (
                <button
                  className="small"
                  key={x}
                  onClick={() => set({ ...r, location: x })}
                >
                  {x}
                </button>
              ))}
          </div>
          {found ? (
            <>
              {choose("stored_at", "Where stored now?", "bins")}
              <div className="actions row">
                {a
                  .active("bins")
                  .slice(0, 5)
                  .map((x: string) => (
                    <button
                      className="small"
                      key={x}
                      onClick={() => set({ ...r, stored_at: x })}
                    >
                      {x}
                    </button>
                  ))}
              </div>
              <details>
                <summary>Finder or possible owner</summary>
                {f("finder", "Found by")}
                {who}
              </details>
            </>
          ) : (
            who
          )}
          <small>Leave anything you don’t know blank.</small>
        </>
      )}
      {step === 2 &&
        list.map((x, n) => (
          <div className="notice stack" key={n}>
            <h3>{x.title || x.name}</h3>
            {x.photo && !batch && (
              <img
                src={media(x.photo)}
                alt={x.title}
                style={{ width: 100, borderRadius: 10 }}
              />
            )}
            {Object.entries({
              location: found
                ? "Found at"
                : lost
                  ? "Last seen"
                  : "Usual location",
              stored_at: "Stored in",
              finder: "Found by",
              name: lost ? "Reported by" : "Name",
              group: c.group,
              contact: "Contact",
              category: "Category",
              brand: "Brand",
              color: "Colour",
              label: "Label",
              tags: "Marks",
              notes: "Notes",
              value: "Value",
              code: "Label ID",
              question: "Private question",
            }).map(
              ([k, label]) =>
                x[k] && (
                  <span key={k}>
                    {label} · {x[k]}
                  </span>
                ),
            )}
            {batch && (
              <button
                onClick={() => {
                  pick(n);
                  next(0);
                }}
              >
                Edit item
              </button>
            )}
          </div>
        ))}
      {task.issue}
      <div className="row guidefoot">
        <button
          disabled={task.busy}
          onClick={() => (step === 0 ? a.close() : next(person ? 0 : step - 1))}
        >
          {step ? "Back" : "Cancel"}
        </button>
        {step === 2 ? (
          <Action busy={task.busy} click={save}>
            {batch
              ? "Save all items"
              : old
                ? "Save changes"
                : person
                  ? "Save name"
                  : found
                    ? "Save found item"
                    : lost
                      ? "Save report"
                      : "Register item"}
          </Action>
        ) : (
          <button
            className="primary"
            disabled={task.busy || (!step && !name?.trim())}
            onClick={() => {
              if (batch && !step) {
                const missing = list.findIndex((x) => !x.title?.trim());
                if (missing >= 0) {
                  pick(missing);
                  return;
                }
              }
              next(person ? 2 : step + 1);
            }}
          >
            {step
              ? "Review"
              : person
                ? "Review"
                : batch && list.some((x) => !x.title?.trim())
                  ? "Next item"
                  : "Continue"}
          </button>
        )}
      </div>
    </div>
  );
}
function Progress({ step, titles }: { step: number; titles: string[] }) {
  useEffect(() => {
    document.querySelector("aside")?.scrollTo(0, 0);
  }, [step]);
  return (
    <div className="progress" aria-live="polite">
      <small>
        Step {step + 1} of {titles.length}
      </small>
      <div className="steps">
        {titles.map((t, i) => (
          <i key={t} className={i <= step ? "done" : ""} />
        ))}
      </div>
      <h2>{titles[step]}</h2>
    </div>
  );
}
export function Detail({ a, r }: { a: Row; r: Row }) {
  const task = useTask(),
    [reply, type] = useState(""),
    [result, note] = useState<Row>({}),
    [audit, fill] = useState<Row>({
      verified_by: a.user,
      returned_to: a.find(r.link)?.name || r.name || "",
    }),
    [phase, advance] = useState(a.returning ? 1 : 0),
    [proof, confirm] = useState(false),
    [link, select] = useState(r.link || ""),
    target = a.find(r.link) || r;
  function status(status: string, extra: Row = {}) {
    task.run(async () => {
      await a.post("status", { ids: [r.id], status, ...extra });
      advance(0);
      confirm(false);
      type("");
      note({});
      select(status === "Unclaimed" ? "" : (extra.link ?? r.link ?? ""));
    });
  }
  function check(reveal = false) {
    task.run(async () => note(await api("check", { id: r.id, reply, reveal })));
  }
  const found = r.kind === "found",
    returned = r.status === "Returned";
  const receipt = [
    r.title,
    r.receipt || r.id,
    "Collected by " + r.returned_to,
    "Verified by " + r.verified_by,
    date(r.returned_at),
    r.handover_note,
  ].join("\n");
  return (
    <div className="stack">
      <div className="row">
        <h2>{r.title || r.name}</h2>
        <small>{r.status || r.code}</small>
      </div>
      {task.issue}
      {!phase &&
        found &&
        !returned &&
        ["Unclaimed", "On hold"].includes(r.status) && (
          <button
            className="primary"
            onClick={() => {
              fill({ ...audit, returned_to: target.name || r.name || "" });
              advance(1);
            }}
          >
            Return this item
          </button>
        )}
      {!phase && (
        <>
          {r.photo && (
            <figure>
              <img src={media(r.photo)} alt={r.title} />
            </figure>
          )}
          <p>
            {[
              r.name,
              r.group,
              r.contact,
              r.category,
              r.color,
              r.brand,
              r.tags,
              r.label,
              r.notes,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <small>
            {date(r.created)} · {r.location || "No location"}
            {r.stored_at ? " · Stored at " + r.stored_at : ""}
          </small>
          {!returned && (
            <div className="row actions">
              <button onClick={() => a.show("edit", r.id)}>Edit details</button>
              {r.kind === "item" && (
                <button onClick={() => a.print([r.id])}>Print label</button>
              )}
              {found && (
                <button onClick={() => a.message(r.id)}>Message contact</button>
              )}
            </div>
          )}
          {r.kind === "lost" && (
            <button
              onClick={() => status(r.status === "Open" ? "Closed" : "Open")}
            >
              {r.status === "Open" ? "Close report" : "Reopen report"}
            </button>
          )}
          {(found || r.kind === "lost") && !returned && (
            <>
              <h3>
                {r.matches?.[0]?.confident
                  ? "Likely match"
                  : "No confident match"}
              </h3>
              {(r.matches || []).map((m: Row) => {
                const other = a.find(m.id);
                return (
                  other && (
                    <div className="suggestion" key={m.id}>
                      <button
                        className="line"
                        onClick={() => a.show("detail", other.id)}
                      >
                        {other.photo && <img src={media(other.photo)} alt="" />}
                        {other.title} · {other.name || other.location} ·{" "}
                        {Math.round(m.score * 100)}%
                      </button>
                      <small>{m.reason}</small>
                      {found && other.id !== r.link && (
                        <button
                          className="small"
                          disabled={task.busy}
                          onClick={() => status("On hold", { link: other.id })}
                        >
                          Hold for {other.name || other.title}
                        </button>
                      )}
                    </div>
                  )
                );
              })}
            </>
          )}
        </>
      )}
      {found &&
        (returned ? (
          <>
            <div className="receipt">
              <strong>RETURNED</strong>
              <p style={{ whiteSpace: "pre-line" }}>{receipt}</p>
            </div>
            <button onClick={() => a.copy(receipt)}>Copy receipt</button>
            <button onClick={() => window.print()}>Print receipt</button>
            <button className="primary" onClick={a.close}>
              Done
            </button>
            <details>
              <summary>Correct a mistake</summary>
              <button onClick={() => status("Unclaimed")}>Reopen item</button>
            </details>
          </>
        ) : (
          <>
            {!phase && (
              <details>
                <summary>Link a report or change status</summary>
                <label>
                  Link a belonging or lost report
                  <select value={link} onChange={(e) => select(e.target.value)}>
                    <option value="">No selection</option>
                    {[...a.all("item"), ...a.all("lost")].map((x: Row) => (
                      <option key={x.id} value={x.id}>
                        {x.title} · {x.name} · {x.code || "Lost report"}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="actions row">
                  <button onClick={() => status("On hold", { link })}>
                    Put on Hold
                  </button>
                  {r.status !== "Unclaimed" && (
                    <button onClick={() => status("Unclaimed")}>Reopen</button>
                  )}
                  <button onClick={() => status("Archived")}>Archive</button>
                  <button onClick={() => status("Donated")}>Donated</button>
                </div>
              </details>
            )}
            {r.link && (
              <p>
                Holding for {target.name || target.title} · {target.contact}
              </p>
            )}
            {!!phase && (
              <>
                <Progress
                  step={phase - 1}
                  titles={["Check ownership", "Record the pickup"]}
                />
                {phase === 1 ? (
                  <>
                    {target.private ? (
                      <>
                        <h3>
                          {target.question || "Describe a private detail."}
                        </h3>
                        <input
                          placeholder="Claim answer"
                          value={reply}
                          onChange={(e) => {
                            note({});
                            type(e.target.value);
                          }}
                        />
                        <div className="row">
                          <button
                            disabled={!reply.trim() || task.busy}
                            onClick={() => check()}
                          >
                            Check answer
                          </button>
                          <button onClick={() => check(true)}>
                            Reveal detail
                          </button>
                        </div>
                        {(result.verdict || result.detail) && (
                          <div className="notice">
                            {result.detail ||
                              (result.verdict === "VERIFIED"
                                ? "Answer confirmed. Continue to record pickup."
                                : "The answer could not be confirmed. Check with the owner and try again.")}
                          </div>
                        )}
                      </>
                    ) : (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={proof}
                          onChange={(e) => confirm(e.target.checked)}
                        />
                        I checked a label, photo or identifying detail with the
                        collector.
                      </label>
                    )}
                    <div className="row">
                      <button
                        onClick={() =>
                          a.returning ? a.show("pickup") : advance(0)
                        }
                      >
                        Back
                      </button>
                      <button
                        className="primary"
                        disabled={
                          target.private
                            ? result.verdict !== "VERIFIED"
                            : !proof
                        }
                        onClick={() => advance(2)}
                      >
                        Continue
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {Object.entries({
                      returned_to: "Collected by",
                      verified_by: "Verified by",
                      handover_note: "Note or typed signature",
                    }).map(([k, l]) => (
                      <Field key={k} r={audit} set={fill} k={k} label={l} />
                    ))}
                    <Action
                      busy={task.busy}
                      disabled={
                        !audit.returned_to?.trim() || !audit.verified_by?.trim()
                      }
                      click={() => status("Returned", audit)}
                    >
                      Confirm return
                    </Action>
                    <button onClick={() => advance(1)}>Back</button>
                  </>
                )}
              </>
            )}
          </>
        ))}
    </div>
  );
}
export function Messages({ a, start }: { a: Row; start: string }) {
  const options = a
    .all("found")
    .filter((x: Row) => ["Unclaimed", "On hold"].includes(x.status));
  function draft(id: string) {
    const r = a.find(id) || {},
      p = a.find(r.link) || r;
    return {
      id,
      contact: p.contact || p.name || "",
      language: p.language || a.c.language,
      text:
        "Hello! " +
        (r.title ? "We may have found your " + r.title + ". " : "") +
        "Please contact " +
        a.c.name +
        " to arrange pickup and confirm ownership.",
    };
  }
  const [form, set] = useState<Row>(draft(start || options[0]?.id)),
    [step, next] = useState(0),
    [message, prepared] = useState(""),
    [voice, toggle] = useState(false),
    task = useTask();
  const renderDraft = (r: Row) => (
    <div className="paper stack" key={r.id}>
      <b>
        {r.title || "Draft"} · {r.model}
      </b>
      <p>{r.text}</p>
      {r.audio && (
        <>
          <audio controls src={media(r.audio)} />
          <a href={media(r.audio)} download="pickup.wav">
            Download WAV
          </a>
        </>
      )}
      <button onClick={() => a.copy(r.text)}>Copy for WhatsApp / SMS</button>
      {r.sent ? (
        <small>Marked sent · {date(r.sent)}</small>
      ) : (
        <button onClick={() => a.post("sent", { id: r.id })}>Mark sent</button>
      )}
    </div>
  );
  return (
    <div className="compose stack">
      <section className="paper stack">
        <Progress
          step={step}
          titles={[
            "Who needs a reminder?",
            "Write your message",
            "Share your reminder",
          ]}
        />
        {step === 0 ? (
          <>
            <label>
              Item
              <select
                value={form.id || ""}
                onChange={(e) => set(draft(e.target.value))}
              >
                <option value="">Custom reminder</option>
                {options.map((x: Row) => (
                  <option key={x.id} value={x.id}>
                    {x.title} · {x.location}
                  </option>
                ))}
              </select>
            </label>
            <Field r={form} set={set} k="contact" label={a.c.contact} />
            <Field
              r={form}
              set={set}
              k="language"
              label="Language"
              options={Object.keys(languages)}
            />
            <button className="primary" onClick={() => next(1)}>
              Continue
            </button>
          </>
        ) : step === 1 ? (
          <>
            <p>{form.contact}</p>
            <textarea
              value={form.text}
              onChange={(e) => set({ ...form, text: e.target.value })}
            />
            {a.live ? (
              <label className="check">
                <input
                  type="checkbox"
                  checked={voice}
                  onChange={(e) => toggle(e.target.checked)}
                />
                Generate spoken note
              </label>
            ) : (
              <small>
                Manual mode · Write the message in the recipient’s language.
              </small>
            )}
            <Action
              busy={task.busy}
              disabled={!form.text.trim()}
              click={() =>
                task.run(async () => {
                  prepared((await a.post("message", { ...form, voice })).id);
                  next(2);
                })
              }
            >
              Prepare message
            </Action>
            <button onClick={() => next(0)}>Back</button>
          </>
        ) : (
          <>
            <p>
              Copy the draft below and send it in your messaging app. Nothing
              was sent automatically.
            </p>
            {a.find(message) && renderDraft(a.find(message))}
            <button
              onClick={() => {
                set(draft(options[0]?.id));
                toggle(false);
                next(0);
              }}
            >
              New reminder
            </button>
          </>
        )}
        {task.issue}
      </section>
      <details>
        <summary>Message history</summary>
        {!a.all("message").length && <p>Prepared drafts will appear here.</p>}
        {a.all("message").map(renderDraft)}
      </details>
    </div>
  );
}
