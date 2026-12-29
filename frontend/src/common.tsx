import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  RotateCcw,
  Mic,
  Square,
  Upload,
  MapPin,
  LoaderCircle,
  Camera,
} from "lucide-react";
import { upload, type State } from "./model";
import type { mount } from "./campus";
export function useTask() {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    set(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please try again.");
    } finally {
      set(false);
    }
  };
  return {
    busy,
    run,
    issue: error ? (
      <p role="alert" className="error">
        {error}
      </p>
    ) : null,
  };
}
export function Action({
  busy,
  children,
  disabled = false,
  click,
}: {
  busy: boolean;
  children: ReactNode;
  disabled?: boolean;
  click?: () => void;
}) {
  return (
    <button
      type={click ? "button" : "submit"}
      disabled={busy || disabled}
      className="primary"
      onClick={click}
    >
      {busy ? (
        <>
          <LoaderCircle className="spin" />
          Working…
        </>
      ) : (
        children
      )}
    </button>
  );
}
export function Zone({
  data,
  value,
  onChange,
}: {
  data: State;
  value: string;
  onChange: (z: string) => void;
}) {
  return (
    <select
      aria-label="Campus zone"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {data.zones.map((z) => (
        <option key={z}>{z}</option>
      ))}
    </select>
  );
}
export function Language({
  data,
  value,
  onChange,
}: {
  data: State;
  value: string;
  onChange: (z: string) => void;
}) {
  return (
    <select
      aria-label="Language"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {Object.entries(data.languages).map(([k, l]) => (
        <option key={k} value={k}>
          {l}
        </option>
      ))}
    </select>
  );
}
export function Voice({
  live,
  onText,
}: {
  live: boolean;
  onText: (s: string, l: string) => void;
}) {
  const recorder = useRef<MediaRecorder | null>(null),
    [recording, set] = useState(false),
    task = useTask();
  const wave = useRef<HTMLCanvasElement>(null);
  useEffect(
    () => () => {
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("Use HTTPS or localhost to record, or type the clue.");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    const context = new AudioContext(),
      analyzer = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyzer);
    const samples = new Uint8Array(256);
    function render() {
      if (rec.state !== "recording" || !stream.active) {
        context.close();
        return;
      }
      analyzer.getByteTimeDomainData(samples);
      const c = wave.current?.getContext("2d");
      if (c) {
        c.clearRect(0, 0, 100, 26);
        c.beginPath();
        c.strokeStyle = "#c34a2c";
        samples.forEach((v, i) =>
          c.lineTo((i * 100) / 256, 13 + (v - 128) * 0.6),
        );
        c.stroke();
      }
      requestAnimationFrame(render);
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      set(false);
      task.run(async () => {
        const ext = rec.mimeType.split(";")[0].split("/")[1];
        const r = await upload(
          new File(chunks, "note." + ext, { type: rec.mimeType }),
          "voice",
        );
        onText(r.text, r.language?.slice(0, 2));
      });
    };
    rec.start();
    set(true);
    render();
    setTimeout(() => {
      if (rec.state === "recording") rec.stop();
    }, 20000);
  }
  return (
    <div>
      {task.issue}
      <button
        className="small"
        type="button"
        disabled={!live || task.busy}
        onClick={() => (recording ? recorder.current?.stop() : task.run(start))}
      >
        {recording ? (
          <>
            <Square />
            Stop
            <canvas ref={wave} width="100" height="26" />
          </>
        ) : (
          <>
            <Mic />
            {task.busy
              ? "Listening…"
              : live
                ? "Record voice"
                : "Voice needs Sarvam"}
          </>
        )}
      </button>
    </div>
  );
}
export function Drop({
  onFiles,
  multi = false,
}: {
  onFiles: (s: string[]) => void;
  multi?: boolean;
}) {
  const task = useTask(),
    input = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  function receive(files: FileList | null) {
    if (!files?.length) return;
    task.run(async () => {
      if (files.length > (multi ? 3 : 1))
        throw Error(multi ? "Choose up to three angles." : "Choose one photo.");
      const paths = await Promise.all(Array.from(files).map((f) => upload(f)));
      onFiles(paths.map((p) => p.path));
    });
  }
  return (
    <div
      onDrop={(e) => {
        e.preventDefault();
        receive(e.dataTransfer.files);
      }}
      onDragOver={(e) => e.preventDefault()}
    >
      <input
        hidden
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple={multi}
        onChange={(e) => receive(e.target.files)}
      />
      <input
        hidden
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => receive(e.target.files)}
      />
      <div className="drop">
        <button
          type="button"
          disabled={task.busy}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {task.busy
            ? "Uploading…"
            : multi
              ? "Choose 1–3 angles"
              : "Upload photo"}
        </button>
        <button type="button" onClick={() => camera.current?.click()}>
          <Camera />
          Camera
        </button>
        <small>
          Or drop {multi ? "photos" : "a photo"} here · JPG, PNG, WebP
        </small>
      </div>
      {task.issue}
    </div>
  );
}
const positions = [
  [13, 18],
  [50, 14],
  [86, 18],
  [50, 40],
  [14, 48],
  [84, 56],
  [17, 77],
  [51, 83],
];
export function Campus({
  data,
  zone,
  select,
  mini = false,
}: {
  data: State;
  zone: string;
  select: (s: string) => void;
  mini?: boolean;
}) {
  const [flat, toggle] = useState(mini),
    [fallback, fail] = useState(false),
    [ready, set] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<ReturnType<typeof mount> | null>(null);
  const ref = useRef({ select, zone, data });
  ref.current = { select, zone, data };
  const selected = data.zones.indexOf(zone);
  function choose(i: number) {
    const { zone, select, data } = ref.current;
    select(data.zones[i] === zone ? "" : data.zones[i] || "");
  }
  useEffect(() => {
    if (flat) return;
    let canceled = false;
    const element = canvas.current!;
    const failed = () => {
      fail(true);
      toggle(true);
    };
    if (!element.getContext("webgl2", { alpha: true, antialias: true })) {
      failed();
      return;
    }
    element.addEventListener("webglcontextlost", failed);
    import("./campus")
      .then((m) => {
        if (canceled) return;
        scene.current = m.mount(host.current!, element, choose);
        scene.current.choose(ref.current.data.zones.indexOf(ref.current.zone));
        set(true);
      })
      .catch(failed);
    return () => {
      canceled = true;
      scene.current?.destroy();
      scene.current = null;
      set(false);
      element.removeEventListener("webglcontextlost", failed);
    };
  }, [flat]);
  useEffect(() => scene.current?.choose(selected), [selected]);
  return (
    <section className={"map " + (mini ? "mini" : "")}>
      {!mini && (
        <div className="row maphead">
          <h2>School map</h2>
          <div className="row tools">
            <div className="seg">
              <button
                disabled={fallback}
                className={flat ? "" : "active"}
                onClick={() => toggle(false)}
              >
                3D
              </button>
              <button
                className={flat ? "active" : ""}
                onClick={() => toggle(true)}
              >
                2D
              </button>
            </div>
            <button
              className="icon"
              aria-label="Reset camera"
              onClick={() => select("")}
            >
              <RotateCcw />
            </button>
          </div>
        </div>
      )}
      <div ref={host} className={"scene " + (flat ? "flat" : "")}>
        {flat ? (
          <svg viewBox="0 0 500 300" preserveAspectRatio="none">
            <rect x="3" y="3" width="494" height="294" rx="18" fill="#d9e5c2" />
            <path
              d="M5 112H494M123 4V295M360 4V295M6 202H490"
              stroke="#fcf7e9"
              strokeWidth="18"
            />
            {positions.map(([x, y], i) => (
              <rect
                key={i}
                x={x * 5 - 55}
                y={y * 3 - 30}
                width="110"
                height="60"
                rx="8"
                fill={
                  i === selected ? "#efb499" : i === 5 ? "#9bc3ac" : "#f9ecd3"
                }
                stroke="#bfae8f"
                onClick={() => choose(i)}
              />
            ))}
          </svg>
        ) : (
          <canvas ref={canvas} aria-label="Interactive campus model" />
        )}
        {data.zones.map((z, i) => {
          const count = data.reports.filter(
            (r) => r.zone === z && r.status !== "returned",
          ).length;
          return (
            <button
              key={z}
              aria-label={z + " · " + count + " open"}
              className={
                "pin " +
                (count ? "open " : "") +
                (i === selected ? "selected" : "")
              }
              style={
                flat
                  ? { left: positions[i][0] + "%", top: positions[i][1] + "%" }
                  : { visibility: ready ? "visible" : "hidden" }
              }
              onClick={() => choose(i)}
            >
              <span>{z}</span>
              {!!count && !mini && <b>{count}</b>}
            </button>
          );
        })}
        {!flat && !ready && <div className="loading">Loading campus…</div>}
      </div>
      {!mini && (
        <div className="mapfoot">
          <MapPin />
          {zone ? "Showing " + zone : "Select a location to filter found items"}
          {zone ? (
            <button className="link" onClick={() => select("")}>
              Show all
            </button>
          ) : (
            <span className="mode">
              <i className={"dot " + (data.live ? "green" : "")} />
              {data.live ? "Sarvam AI" : "Local CLIP"}
              {data.students.some((s) => s.sample) ? " · Sample data" : ""}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
