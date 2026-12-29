import { useState, useEffect } from "react";
import {
  ArrowRight,
  ChevronRight,
  Camera,
  KeyRound,
  BookOpen,
  Search,
  HandHeart,
  Plus,
  UserRound,
  School,
  Download,
} from "lucide-react";
import { Action, Media, useTask } from "./common";
import {
  wid,
  useSpace,
  entry,
  download,
  defaults,
  api,
  upload,
  presets,
  saveSession,
  type Row,
} from "./model";
export function Brand() {
  return (
    <a href="./" className="brand">
      <img src="./mark.svg" alt="" />
      Foundry
    </a>
  );
}
export function Pass({ pass, name }: { pass: string; name: string }) {
  return (
    <div className="stack pass">
      <small>Workspace code</small>
      <b>{wid}</b>
      <small>Private sign-in key for {name}</small>
      <code>{pass}</code>
      <button
        onClick={() =>
          download(
            new Blob([
              "Foundry\n" +
                name +
                "\n" +
                entry() +
                "\nWorkspace: " +
                wid +
                "\nPrivate sign-in key: " +
                pass +
                "\nKeep this file private.",
            ]),
            "Foundry-access.txt",
          )
        }
      >
        <Download />
        Save sign-in details
      </button>
    </div>
  );
}
export function Welcome({ enter }: { enter: () => void }) {
  const [stage, go] = useState(wid ? "confirm" : "start"),
    [room, setRoom] = useState<Row>({}),
    [code, setCode] = useState(wid),
    [preset, choose] = useState("Classroom"),
    [name, setName] = useState(""),
    [teacher, setTeacher] = useState(""),
    [pass, type] = useState(""),
    [role, setRole] = useState(""),
    task = useTask();
  function confirmRoom() {
    task.run(async () => {
      useSpace(code.trim().toUpperCase());
      setRoom(await api("confirm"));
      go("role");
    });
  }
  useEffect(() => {
    if (wid) confirmRoom();
  }, []);
  const sign = (role: string) =>
    task.run(async () => {
      const data = await api("login", { role, pass });
      saveSession(data);
      enter();
    });
  const field = (
    title: string,
    v: string,
    set: (s: string) => void,
    click: () => void,
    placeholder: string,
    password = false,
  ) => (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        click();
      }}
    >
      <h2>{title}</h2>
      <input
        autoFocus
        required
        aria-label={title}
        maxLength={90}
        type={password ? "password" : "text"}
        placeholder={placeholder}
        value={v}
        onChange={(e) => set(e.target.value)}
      />
      <Action busy={task.busy} disabled={!v.trim()}>
        {password ? "Sign in" : "Continue"}
        <ArrowRight />
      </Action>
    </form>
  );
  const back: Row = {
    confirm: "start",
    preset: "start",
    name: "preset",
    teacher: "name",
    role: "confirm",
    key: "role",
  };
  return (
    <main className="book">
      <Brand />
      <div className="spread">
        <div className="cover">
          <p className="kicker">The lost &amp; found</p>
          <h1>
            Little things.
            <br />
            <em>Big relief.</em>
          </h1>
          <img
            src="./belongings.svg"
            alt="An illustrated school bag, lunch box and bottle"
          />
        </div>
        <div className="chapter stack" key={stage}>
          {stage === "start" && (
            <>
              <h2>Where do we start?</h2>
              <p>Open your class or group with the code your teacher shared.</p>
              <button
                disabled={task.busy}
                className="primary"
                onClick={() => go("confirm")}
              >
                Enter workspace code <ArrowRight />
              </button>
              <button
                disabled={task.busy}
                className="link"
                onClick={() => go("preset")}
              >
                <Plus />
                Create a workspace as admin
              </button>
              <button
                className="link trial"
                disabled={task.busy}
                onClick={() =>
                  task.run(async () => {
                    const data = await api("/create", {
                      config: {
                        ...defaults("Classroom"),
                        name: "Sample class · 4B",
                      },
                      name: "Anita",
                    });
                    saveSession(data);
                    setTeacher("Anita");
                    type(data.pass);
                    try {
                      const [owner] = await api("people", [
                        { name: "Alex", group: "Blue table", language: "en" },
                        { name: "Sam", group: "Red table" },
                      ]);
                      const shots = await Promise.all(
                        ["00", "01"].map(
                          async (n) =>
                            (
                              await upload(
                                new File(
                                  [
                                    await (
                                      await fetch("./" + n + ".jpg")
                                    ).blob(),
                                  ],
                                  n + ".jpg",
                                  { type: "image/jpeg" },
                                ),
                              )
                            ).path,
                        ),
                      );
                      await api("save", [
                        {
                          kind: "item",
                          owner,
                          title: "Blue bottle",
                          brand: "Milton",
                          category: "Bottles",
                          color: "Blue",
                          marks: "Yellow star",
                          photos: [shots[0]],
                          code: "LF-1042",
                          question: "What’s on the underside?",
                          answer: "green tape",
                        },
                        {
                          kind: "item",
                          owner,
                          title: "Yellow backpack",
                          category: "Bags",
                          color: "Yellow",
                          photos: [shots[1]],
                        },
                      ]);
                      await api("save", [
                        {
                          kind: "found",
                          title: "Blue bottle",
                          color: "Blue",
                          marks: "Yellow star",
                          stored_at: "Shelf A",
                          location: "Reading Corner",
                          photos: [shots[0]],
                        },
                      ]);
                    } finally {
                      go("created");
                    }
                  })
                }
              >
                {task.busy
                  ? "Preparing your sample class…"
                  : "Try a sample class →"}
              </button>
            </>
          )}
          {stage === "confirm" &&
            field(
              "What’s the workspace code?",
              code,
              setCode,
              confirmRoom,
              "12 characters",
            )}
          {stage === "preset" && (
            <>
              <small>1 / 3 · Admin setup</small>
              <h2>Where will you use Foundry?</h2>
              {Object.entries(presets).map(([k, [label]]) => (
                <button
                  className="route"
                  key={k}
                  onClick={() => {
                    choose(k);
                    go("name");
                  }}
                >
                  {label}
                  <ArrowRight />
                </button>
              ))}
            </>
          )}
          {stage === "name" && (
            <>
              <small>2 / 3 · {presets[preset][0]}</small>
              {field(
                "Name your workspace",
                name,
                setName,
                () => go("teacher"),
                "e.g. Maple · Class 5B",
              )}
            </>
          )}
          {stage === "teacher" && (
            <>
              <small>3 / 3 · {name}</small>
              {field(
                "Who’s in charge?",
                teacher,
                setTeacher,
                () =>
                  task.run(async () => {
                    const data = await api("/create", {
                      config: { ...defaults(preset), name },
                      name: teacher,
                    });
                    saveSession(data);
                    type(data.pass);
                    go("created");
                  }),
                "Your name",
              )}
              <p>Only you can add students and register belongings.</p>
            </>
          )}
          {stage === "created" && (
            <>
              <h2>Keep your key safe.</h2>
              <p>
                Save this now. You’ll need it to sign in again. Share only the
                workspace code with your class.
              </p>
              <Pass pass={pass} name={teacher} />
              <button className="primary" onClick={enter}>
                Open my workspace <ArrowRight />
              </button>
            </>
          )}
          {stage === "role" && (
            <>
              <small>{wid} · Workspace confirmed</small>
              <h2>{room.name}</h2>
              <p>How are you joining?</p>
              {["Admin", "Student / user", "Guest · I found something"].map(
                (label, i) => (
                  <button
                    className="route"
                    key={label}
                    disabled={task.busy || (i === 2 && !room.ready)}
                    onClick={() => {
                      type("");
                      if (i === 2) sign("guest");
                      else {
                        setRole(i ? "student" : "admin");
                        go("key");
                      }
                    }}
                  >
                    {[<School />, <UserRound />, <Camera />][i]}
                    {label}
                    <ArrowRight />
                  </button>
                ),
              )}
              {!room.ready && (
                <small>
                  Guest reporting opens once the first belonging is registered.
                </small>
              )}
            </>
          )}
          {stage === "key" && (
            <>
              <small>
                {room.name} · {role}
              </small>
              {field(
                "Your sign-in key",
                pass,
                type,
                () => sign(role),
                "Paste your private key",
                true,
              )}
              <small>
                <KeyRound />{" "}
                {role === "student"
                  ? "Ask your teacher for your personal key."
                  : "Use the admin key saved during setup."}
              </small>
            </>
          )}
          {task.issue}
          {back[stage] && (
            <button
              className="link back"
              disabled={task.busy}
              onClick={() => task.run(async () => go(back[stage]))}
            >
              ← Back
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
export function Home({ a }: { a: Row }) {
  const admin = a.role === "admin",
    items = a.all("item"),
    people = a.all("person");
  const first = !people.length;
  const actions = [
    ["I found something", Camera, "found"],
    ["I lost something", Search, "lost"],
    ...(admin
      ? ([
          ["Return an item", HandHeart, "pickup"],
          ["Register a belonging", BookOpen, "item"],
        ] as const)
      : []),
  ] as const;
  const pending = a
    .all("found")
    .filter((x: Row) => ["On hold", "Unclaimed"].includes(x.status));
  return (
    <>
      <div className="spread daily">
        <div className="cover">
          <p className="kicker">{a.c.name}</p>
          <h1>
            Hello,
            <br />
            <em>{a.user}!</em>
          </h1>
          <img src="./belongings.svg" alt="" />
        </div>
        <div className="chapter stack">
          {admin && !items.length ? (
            <>
              <small>
                Step {first ? "1" : "2"} of 2 · Set up your register
              </small>
              <h2>
                {first ? "Who’s in your group?" : "Let’s add a belonging."}
              </h2>
              <p>
                {first
                  ? "Start with one name or import your list. Each person gets a private collection."
                  : "Choose the owner, take photos from different sides and check the details. This unlocks reporting."}
              </p>
              <button
                className="primary"
                onClick={() => a.show(first ? "person" : "item")}
              >
                {first ? "Add a student" : "Register a belonging"}
                <ArrowRight />
              </button>
              {!first && (
                <button className="link" onClick={() => a.show("person")}>
                  + Add another student
                </button>
              )}
            </>
          ) : (
            <>
              <h2>{admin ? "What happened today?" : "My belongings"}</h2>
              {!admin && (
                <>
                  {items.length ? (
                    items.map((x: Row) => (
                      <button
                        className="route"
                        key={x.id}
                        onClick={() => a.show("mine", x.id)}
                      >
                        <Media id={x.photo} />
                        {x.title}
                        <ChevronRight />
                      </button>
                    ))
                  ) : (
                    <p>
                      Your teacher can register items for you. They’ll appear
                      here.
                    </p>
                  )}
                </>
              )}
              {a.ready &&
                actions.map(([label, Icon, k]) => (
                  <button key={k} className="route" onClick={() => a.show(k)}>
                    <Icon />
                    {label}
                    <ArrowRight />
                  </button>
                ))}
            </>
          )}
        </div>
      </div>
      {admin ? (
        <>
          <div className="row shelfTitle">
            <h2>Waiting for pickup · {pending.length}</h2>
            <button className="link" onClick={() => a.go(1)}>
              All finds →
            </button>
          </div>
          {pending.slice(0, 5).map((x: Row) => (
            <button
              key={x.id}
              className="route"
              onClick={() => a.show("detail", x.id)}
            >
              <Media id={x.photo} />
              {x.title}
              <small>
                {x.stored_at || x.location} · {x.status}
              </small>
              <ChevronRight />
            </button>
          ))}
          <details className="summary">
            <summary>Activity & totals</summary>
            {a.overview}
          </details>
        </>
      ) : (
        a.all("lost").map((x: Row) => (
          <p key={x.id}>
            Lost report · {x.title} · {x.status}
          </p>
        ))
      )}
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
          {r.photo && <Media id={r.photo} />}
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
