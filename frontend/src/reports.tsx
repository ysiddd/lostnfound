import { useState, useEffect } from "react";
import {
  Check,
  Copy,
  Download,
  Send,
  MessageCircle,
  Scan,
  Plus,
  ArrowRight,
  AudioLines,
  MapPin,
} from "lucide-react";
import {
  api,
  itemFor,
  owner,
  percent,
  statuses,
  type Found,
  type Actions,
  type Alert,
} from "./model";
import { Campus, Voice, Drop, Zone, Language, Action, useTask } from "./common";
const samples = [
  ["00", "Star bottle", 5],
  ["10", "Heart bottle", 1],
  ["02", "Lunch box", 4],
  ["01", "Backpack", 7],
] as const;
export function ScanPage({ a, initial }: { a: Actions; initial: string }) {
  const [path, set] = useState(""),
    [zone, pick] = useState(initial || a.data.zones[0]),
    [clue, type] = useState(""),
    [language, lang] = useState(""),
    [ocr, read] = useState(false),
    [stage, step] = useState(""),
    [key, done] = useState(""),
    [finder, who] = useState("Teacher"),
    task = useTask();
  const report = a.data.reports.find((r) => r.code === key);
  function scan() {
    task.run(async () => {
      try {
        step("Preparing photo");
        const result = await api("scan", {
          path,
          clue,
          zone,
          language,
          ocr,
          finder,
        });
        for (let i = 0; i < 600; i++) {
          await new Promise((r) => setTimeout(r, 350));
          const job = await api("jobs/" + result.code);
          if (job.error) throw Error(job.error);
          if (job.done) {
            await a.refresh();
            done(result.code);
            a.notify("Saved · " + job.source);
            window.scrollTo(0, 0);
            return;
          }
          step(job.stage);
        }
        throw Error("Still processing. Check Home before retrying.");
      } finally {
        step("");
      }
    });
  }
  if (report)
    return (
      <div className="narrow">
        <div className="row title">
          <h1>Match results</h1>
          <button
            onClick={() => {
              done("");
              set("");
              type("");
              lang("");
            }}
          >
            Scan another
          </button>
        </div>
        <div className="paper">
          <Report report={report} a={a} />
        </div>
      </div>
    );
  return (
    <>
      <div className="row title">
        <h1>Scan found item</h1>
        <span>Step 1 of 2</span>
      </div>
      <div className="columns">
        <section className="paper stack">
          <h2>Found photo</h2>
          {path ? (
            <div className={"selectedphoto " + (stage ? "scanning" : "")}>
              <img src={path} alt="Selected item" />
              <button disabled={task.busy} onClick={() => set("")}>
                Change photo
              </button>
            </div>
          ) : (
            <Drop onFiles={(paths) => set(paths[0])} />
          )}
          <h3>Try a sample photo</h3>
          <div className="samples">
            {samples.map(([id, name, i]) => (
              <button
                key={id}
                disabled={task.busy}
                className={path.includes("/" + id + ".") ? "chosen" : ""}
                onClick={() => {
                  set("/samples/" + id + ".jpg");
                  pick(a.data.zones[i]);
                }}
              >
                <img src={"/samples/" + id + ".jpg"} alt="" />
                {name}
              </button>
            ))}
          </div>
        </section>
        <section className="paper stack">
          <h2>Where was it found?</h2>
          <div className="pair">
            <label>
              Campus zone
              <Zone data={a.data} value={zone} onChange={pick} />
            </label>
            <label>
              Found by
              <input value={finder} onChange={(e) => who(e.target.value)} />
            </label>
          </div>
          <Campus
            data={a.data}
            zone={zone}
            select={(z) => {
              if (z) pick(z);
            }}
            mini
          />
          <div className="row">
            <h3>Extra clues</h3>
            <Voice
              live={a.data.live}
              onText={(s, l) => {
                type(s);
                lang(l);
              }}
            />
          </div>
          <textarea
            placeholder="Describe any stickers, names or scratches…"
            value={clue}
            onChange={(e) => type(e.target.value)}
          />
          <label className="check">
            <input
              type="checkbox"
              disabled={!a.data.live}
              checked={ocr}
              onChange={(e) => read(e.target.checked)}
            />
            Read handwritten label · Sarvam Vision
          </label>
          {task.issue}
          {stage ? (
            <div role="status" className="notice">
              {stage}…
            </div>
          ) : (
            <Action busy={task.busy} click={scan} disabled={!path}>
              <Scan />
              Find matches
            </Action>
          )}
        </section>
      </div>
    </>
  );
}
export function Report({ a, report: r }: { a: Actions; report: Found }) {
  const [index, pick] = useState(0),
    [reply, set] = useState(""),
    [view, angle] = useState(0),
    [proof, note] = useState(""),
    task = useTask();
  const item = itemFor(a.data, r),
    student = owner(a.data, item),
    latest = r.history?.at(-1);
  const verified =
    latest?.verdict === "VERIFIED" && Date.now() / 1000 - latest.at < 900;
  const submit = (method: string) =>
    task.run(async () => {
      await api("reports/" + r.code + "/" + method, {
        answer: reply,
        index,
        proof,
      });
      await a.refresh();
      set("");
    });
  return (
    <div className="stack">
      <div className="row">
        <h2>{r.profile.title}</h2>
        <span className={"status " + r.status}>{statuses[r.status]}</span>
      </div>
      <small>
        {r.sample ? "Sample · " : ""}
        {r.code} · {r.zone} · {r.finder} ·{" "}
        {new Date(r.created * 1000).toLocaleString("en-IN")}
      </small>
      <div className={item ? "pair" : ""}>
        <figure>
          <img src={r.photo} alt="Found" />
          <figcaption>Found photo</figcaption>
        </figure>
        {item && (
          <figure>
            <img src={item.views[view].crop} alt="Registered" />
            <figcaption>
              Registered{" "}
              {item.views.length > 1 && (
                <button
                  className="link"
                  onClick={() => angle((view + 1) % item.views.length)}
                >
                  {item.views[view].angle} →
                </button>
              )}
            </figcaption>
          </figure>
        )}
      </div>
      {r.transcript && <p>“{r.transcript}”</p>}
      {student && (
        <>
          <div className="row">
            <h3>
              {student.name} · {student.grade}
            </h3>
            <b>{percent(r.score)} match</b>
          </div>
          <p>{r.explanation}</p>
          <div className="scores">
            {(
              [
                ["Visual similarity", r.visual],
                ["Label & OCR", r.ocr],
                ["Attributes", r.attributes],
                ["Campus context", r.context],
              ] as const
            ).map(([name, n]) => (
              <div key={name}>
                {name}
                <progress value={n} max="1" />
                <b>{percent(n)}</b>
              </div>
            ))}
          </div>
        </>
      )}
      {r.status === "returned" ? (
        <div className="receipt">
          <strong>RETURNED</strong>
          <p>
            {r.audit.receipt || r.code} ·{" "}
            {new Date(r.audit.returned * 1000).toLocaleString("en-IN")}
          </p>
          {r.audit.method}
        </div>
      ) : !student ? (
        <>
          <div className="notice">
            No confident match. Saved to the unclaimed shelf so students can
            search for it.
          </div>
          <details>
            <summary>Return after independent ownership check</summary>
            <div className="stack">
              <p>
                Ask for proof such as a dated photo, then have a second staff
                member confirm it. Never release on visual similarity alone.
              </p>
              <label>
                Evidence and witness
                <textarea
                  value={proof}
                  onChange={(e) => note(e.target.value)}
                />
              </label>
              <Action
                click={() => submit("return")}
                busy={task.busy}
                disabled={proof.trim().length < 12}
              >
                Record witnessed return
              </Action>
            </div>
          </details>
        </>
      ) : (
        <>
          <hr />
          <div className="row">
            <h3>Owner verification</h3>
            {r.questions.length > 1 && (
              <button
                className="link"
                onClick={() => {
                  pick(index ? 0 : 1);
                  set("");
                }}
              >
                Other question
              </button>
            )}
          </div>
          <p>{r.questions[index]}</p>
          <input
            aria-label="Claim answer"
            placeholder="Student’s answer"
            value={reply}
            onChange={(e) => set(e.target.value)}
          />
          <div className="row">
            <Voice live={a.data.live} onText={set} />
            <Action
              busy={task.busy}
              disabled={!reply.trim()}
              click={() => submit("verify")}
            >
              Check Answer
            </Action>
          </div>
          {latest && (
            <div className={"notice " + (verified ? "good" : "")}>
              <strong>
                {verified
                  ? "Verified match"
                  : latest.verdict === "MISMATCH"
                    ? "Mismatch"
                    : "Needs second check"}
              </strong>
              <p>
                {latest.rationale} · {latest.model}
              </p>
            </div>
          )}
          <button
            className="primary"
            disabled={!verified || task.busy}
            onClick={() => submit("return")}
          >
            <Check />
            Verify &amp; Mark Returned
          </button>
          <button
            onClick={() => {
              a.go("Messages");
              a.show("", r.code);
            }}
          >
            <MessageCircle />
            Hold &amp; Message Parent
          </button>
        </>
      )}
      {task.issue}
    </div>
  );
}
export function LostForm({ a }: { a: Actions }) {
  const [language, lang] = useState("en"),
    [description, set] = useState(""),
    [zone, pick] = useState(a.data.zones[0]),
    task = useTask();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        task.run(async () => {
          await api("lost", {
            ...Object.fromEntries(f),
            zone,
            description,
            language,
          });
          await a.refresh();
          a.go("Messages");
          a.show("", "lost-list");
          a.notify("Lost report saved");
        });
      }}
    >
      <div className="pair">
        <label>
          Student or parent
          <input required name="reporter" />
        </label>
        <label>
          Class
          <input name="grade" />
        </label>
      </div>
      <label>
        Last seen near
        <Zone data={a.data} value={zone} onChange={pick} />
      </label>
      <label>
        Preferred language
        <Language data={a.data} value={language} onChange={lang} />
      </label>
      <label>
        What went missing?
        <textarea
          required
          minLength={2}
          value={description}
          onChange={(e) => set(e.target.value)}
          placeholder="Yellow backpack with a black zip"
        />
      </label>
      <Voice
        live={a.data.live}
        onText={(s, l) => {
          set(s);
          if (l in a.data.languages) lang(l);
        }}
      />
      <small>
        {a.data.live
          ? "Describe it in your language. We’ll search unclaimed photos."
          : "Local CLIP works best with English descriptions. Turn on Sarvam for translation."}
      </small>
      {task.issue}
      <Action busy={task.busy}>
        Search found photos <ArrowRight />
      </Action>
    </form>
  );
}
export function Messages({ a, focus }: { a: Actions; focus: string }) {
  const [alerts, toggle] = useState(!!focus && focus !== "lost-list");
  useEffect(() => {
    if (focus) toggle(focus !== "lost-list");
  }, [focus, a.data.lost.length]);
  return (
    <>
      <div className="row title">
        <h1>Messages</h1>
        <button className="primary" onClick={() => a.show("lost")}>
          <Plus />
          Report Lost
        </button>
      </div>
      <div className="seg">
        <button
          className={!alerts ? "active" : ""}
          onClick={() => toggle(false)}
        >
          Lost Reports
        </button>
        <button className={alerts ? "active" : ""} onClick={() => toggle(true)}>
          Parent Alerts
        </button>
      </div>
      {alerts ? (
        <Alerts a={a} focus={focus} />
      ) : (
        <div className="stack spaced">
          {!a.data.lost.length && (
            <div className="paper empty">
              <h2>No lost reports yet</h2>
              <p>Describe a missing item to search the unclaimed shelf.</p>
              <button onClick={() => a.show("lost")}>Create lost report</button>
            </div>
          )}
          {a.data.lost.map((l) => {
            const found = l.matches
              .map((m) =>
                a.data.reports.find(
                  (r) => r.code === m.code && r.status === "unclaimed",
                ),
              )
              .filter(Boolean) as Found[];
            return (
              <section className="paper stack" key={l.code}>
                <h3>
                  {l.reporter} · {l.zone}
                </h3>
                <p>{l.description}</p>
                {l.summary !== l.description && <small>{l.summary}</small>}
                <h3>
                  {found.length
                    ? "Possible matches"
                    : "No current matches. New finds will be checked automatically."}
                </h3>
                <div className="samples">
                  {found.map((r) => (
                    <button
                      key={r.code}
                      onClick={() => a.show("report", r.code)}
                    >
                      <img src={r.photo} alt="" />
                      {r.profile.title}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
function Alerts({ a, focus }: { a: Actions; focus: string }) {
  const options = a.data.reports.filter((r) => r.status === "matched_hold");
  const [key, choose] = useState(
      options.find((r) => r.code === focus)?.code || options[0]?.code || "",
    ),
    student = owner(
      a.data,
      itemFor(
        a.data,
        options.find((r) => r.code === key),
      ),
    );
  const [language, lang] = useState(student?.language || "en"),
    [voice, toggle] = useState(a.data.live),
    [draft, set] = useState<Alert>(),
    task = useTask();
  useEffect(() => {
    const selected = !options.some((r) => r.code === key)
      ? options[0]
      : undefined;
    if (selected && selected.code !== key) {
      choose(selected.code);
      lang(owner(a.data, itemFor(a.data, selected))?.language || "en");
      set(undefined);
    }
  }, [focus, a.data.reports]);
  return (
    <div className="columns spaced">
      <section className="stack paper">
        <h2>Pickup message</h2>
        {options.length ? (
          <>
            <label>
              Student &amp; item
              <select
                value={key}
                onChange={(e) => {
                  choose(e.target.value);
                  lang(
                    owner(
                      a.data,
                      itemFor(
                        a.data,
                        options.find((r) => r.code === e.target.value),
                      ),
                    )?.language || "en",
                  );
                  set(undefined);
                }}
              >
                {options.map((r) => (
                  <option value={r.code} key={r.code}>
                    {owner(a.data, itemFor(a.data, r))?.name} ·{" "}
                    {r.profile.title} · {r.zone}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Parent language
              <Language
                data={a.data}
                value={language}
                onChange={(l) => {
                  lang(l);
                  set(undefined);
                }}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={voice}
                disabled={!a.data.live}
                onChange={(e) => {
                  toggle(e.target.checked);
                  set(undefined);
                }}
              />
              Spoken voice message · Bulbul
            </label>
            {!a.data.live && (
              <small>
                Using local templates. Turn on Sarvam for spoken messages.
              </small>
            )}
            {task.issue}
            <Action
              busy={task.busy}
              click={() =>
                task.run(async () => {
                  set(
                    await api("alerts", {
                      report: key,
                      language,
                      voice: voice && a.data.live,
                    }),
                  );
                  await a.refresh();
                })
              }
            >
              <AudioLines />
              Preview message
            </Action>
          </>
        ) : (
          <p>Scan an item to prepare a pickup message for a matched student.</p>
        )}
        {a.data.alerts.length > 0 && (
          <details>
            <summary>Recent drafts</summary>
            {a.data.alerts.map((r) => (
              <button className="line" key={r.id} onClick={() => set(r)}>
                {r.recipient} · {a.data.languages[r.language]}
                <ArrowRight />
              </button>
            ))}
          </details>
        )}
      </section>
      <section className="paper stack">
        <h2>Parent preview</h2>
        {draft ? (
          <>
            <small>
              {draft.recipient} · {draft.models}
            </small>
            <p className="notice good">{draft.message}</p>
            {draft.audio ? (
              <>
                <audio controls src={draft.audio} />
                <a download="pickup.wav" href={draft.audio}>
                  <Download />
                  Download WAV
                </a>
              </>
            ) : (
              voice && (
                <small>
                  No voice attached. Check the connection and regenerate.
                </small>
              )
            )}
            <button
              onClick={() =>
                task.run(async () => {
                  await navigator.clipboard.writeText(draft.message);
                  a.notify("Message copied");
                })
              }
            >
              <Copy />
              Copy text
            </button>
            <a
              className="button primary"
              href={
                "https://wa.me/" +
                (
                  owner(
                    a.data,
                    itemFor(
                      a.data,
                      a.data.reports.find((r) => r.code === draft.report),
                    ),
                  )?.phone || ""
                ).replace(/\D/g, "") +
                "?text=" +
                encodeURIComponent(draft.message)
              }
              target="_blank"
              rel="noreferrer"
            >
              <Send />
              Open WhatsApp
            </a>
            <small>
              Review the recipient and send in WhatsApp. Attach the downloaded
              voice note separately.
            </small>
          </>
        ) : (
          <p>
            Choose a match and preview the message before sharing it with the
            family.
          </p>
        )}
      </section>
    </div>
  );
}
type Trace = {
  id: number;
  capability: string;
  model: string;
  mode: string;
  ms: number;
  note: string;
  created: number;
};
export function Inspector({ a }: { a: Actions }) {
  const [traces, inspect] = useState<Trace[] | null>(null),
    [key, set] = useState(""),
    [result, note] = useState(""),
    task = useTask();
  function settings(action: string) {
    task.run(async () => {
      const r = await api("settings", { key, action });
      note(
        action === "test" || action === "enable"
          ? "Connection verified in " + r.ms + " ms."
          : "Using local CLIP.",
      );
      if (action !== "test") set("");
      await a.refresh();
    });
  }
  function load() {
    task.run(async () => inspect(await api("traces")));
  }
  return (
    <div className="stack">
      <div className="seg">
        <button
          className={!traces ? "active" : ""}
          onClick={() => inspect(null)}
        >
          Settings
        </button>
        <button className={traces ? "active" : ""} onClick={load}>
          AI call trace
        </button>
      </div>
      {task.issue}
      {!traces ? (
        <>
          <h3>
            {a.data.live
              ? "Sarvam enabled"
              : a.data.configured
                ? "Local mode"
                : "No Sarvam API key"}
          </h3>
          <p>
            CLIP runs on this server. Enabling Sarvam sends photos, recordings
            and relevant details to Sarvam for processing.
          </p>
          <label>
            Sarvam API key
            <input
              type="password"
              value={key}
              autoComplete="off"
              onChange={(e) => set(e.target.value)}
              placeholder={
                a.data.configured
                  ? "Key configured"
                  : "Paste key to enable live features"
              }
            />
          </label>
          <small>
            Changes apply to this server until restart. The environment key
            stays on disk.
          </small>
          <div className="row actions">
            <button disabled={task.busy} onClick={() => settings("test")}>
              Test Connection
            </button>
            <button
              className="primary"
              disabled={task.busy}
              onClick={() => settings("enable")}
            >
              Enable Sarvam
            </button>
          </div>
          {task.busy && <p>Checking…</p>}
          {result && <div className="notice">{result}</div>}
          <button
            disabled={task.busy || !a.data.live}
            onClick={() => settings("local")}
          >
            Use local CLIP
          </button>
          <button disabled={task.busy} onClick={() => settings("clear")}>
            Clear runtime key
          </button>
          <a target="_blank" href="/docs" rel="noreferrer">
            Open API documentation
          </a>
        </>
      ) : (
        <>
          <h3>How matching works</h3>
          <p>
            Gemma 4 locates items. CLIP compares views. Labels, marks and
            location refine the shortlist. Sarvam 105B reviews the evidence and
            checks private answers.
          </p>
          <div className="row">
            <button onClick={load}>Refresh</button>
            <a
              download="campusfind-trace.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(
                  JSON.stringify(
                    {
                      model: a.data.model,
                      items: a.data.items.length,
                      reports: a.data.reports.length,
                      traces,
                    },
                    null,
                    2,
                  ),
                )
              }
            >
              <Download />
              Export Demo Report
            </a>
          </div>
          {traces.map((t) => (
            <div key={t.id} className="trace">
              <div className="row">
                <b>{t.capability}</b>
                <span>{t.ms} ms</span>
              </div>
              <small>
                {t.model} · {t.mode === "live_sarvam" ? "Sarvam" : "Local"} ·{" "}
                {t.note} · {new Date(t.created * 1000).toLocaleTimeString()}
              </small>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
