import { useState, useEffect, useRef, type ReactNode } from "react";
import { Mic, X, Square, Upload, LoaderCircle, Camera } from "lucide-react";
import { upload, request, entry } from "./model";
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
  onBusy,
}: {
  onFiles: (s: string[]) => void;
  multi?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const task = useTask(),
    input = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  function receive(files: FileList | null) {
    if (!files?.length) return;
    onBusy?.(true);
    task
      .run(async () => {
        if (files.length > (multi ? 6 : 1))
          throw Error(multi ? "Choose up to six angles." : "Choose one photo.");
        const paths = await Promise.all(
          Array.from(files).map((f) => upload(f)),
        );
        onFiles(paths.map((p) => p.path));
        if (input.current) input.current.value = "";
        if (camera.current) camera.current.value = "";
      })
      .finally(() => onBusy?.(false));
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
          {task.busy ? "Uploading…" : multi ? "Choose photos" : "Upload photo"}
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
export function Drawer({
  title,
  children,
  close,
  wide,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide: boolean;
}) {
  const drawer = useRef<HTMLElement>(null);
  useEffect(() => {
    const focus = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    const el = drawer.current!;
    (
      el.querySelector<HTMLElement>(".quick input") ||
      el.querySelector("button")
    )?.focus();
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const targets = [
        ...el.querySelectorAll<HTMLElement>(
          "a,button:not(:disabled),input:not([hidden]),select,textarea,audio,summary",
        ),
      ].filter((x) => x.offsetWidth);
      const start = targets[0],
        end = targets.at(-1);
      if (e.shiftKey && document.activeElement === start) {
        e.preventDefault();
        end?.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        start.focus();
      }
    }
    el.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = "";
      el.removeEventListener("keydown", trap);
      focus?.focus();
    };
  }, []);
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <aside
        ref={drawer}
        className={wide ? "wide" : ""}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row drawerhead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="drawerbody">{children}</div>
      </aside>
    </div>
  );
}

export function Media({
  id,
  alt = "",
  audio = false,
}: {
  id: string;
  alt?: string;
  audio?: boolean;
}) {
  const [url, set] = useState("");
  useEffect(() => {
    let active = true,
      src = "";
    set("");
    request("media/" + id)
      .then((x) => x.blob())
      .then((b) => {
        if (active) {
          src = URL.createObjectURL(b);
          set(src);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [id]);
  return audio ? (
    <>
      <audio src={url || undefined} controls />
      {url && (
        <a href={url} download="pickup.wav">
          Download WAV
        </a>
      )}
    </>
  ) : (
    <img src={url || undefined} alt={alt} />
  );
}
import QRCode from "qrcode";
export function QR({ code }: { code: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    QRCode.toDataURL(entry() + "&item=" + encodeURIComponent(code), {
      width: 320,
      margin: 2,
    }).then(set);
  }, [code]);
  return <img src={url || undefined} alt={"QR for " + code} />;
}
