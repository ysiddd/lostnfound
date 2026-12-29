import { useState, useEffect } from "react";
import { type Row, date, api, languages } from "./model";
import { Media, Action, useTask } from "./common";
import { Field } from "./setup";
import { Student } from "./journey";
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
          {r.photos?.length > 1 ? (
            <div className="angles">
              {r.photos.map((k: string) => (
                <Media key={k} id={k} />
              ))}
            </div>
          ) : (
            r.photo && (
              <figure>
                <Media id={r.photo} alt={r.title} />
              </figure>
            )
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
              r.marks,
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
          {r.kind === "person" && <Student a={a} r={r} />}
          {found &&
            !returned &&
            !r.link &&
            ["Unclaimed", "On hold"].includes(r.status) && (
              <button onClick={() => a.show("convert", r.id)}>
                Register as a new belonging
              </button>
            )}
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
                        {other.photo && <Media id={other.photo} />}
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

                      handover_note: "Note or typed signature",
                    }).map(([k, l]) => (
                      <Field key={k} r={audit} set={fill} k={k} label={l} />
                    ))}
                    <Action
                      busy={task.busy}
                      disabled={
                        !audit.returned_to?.trim() || !audit.verified_by?.trim()
                      }
                      click={() => status("Returned", { ...audit, proof })}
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
          <Media id={r.audio} audio />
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
