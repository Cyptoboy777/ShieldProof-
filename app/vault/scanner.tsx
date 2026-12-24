"use client";
import { useState, useRef, useEffect } from "react";
import {
  Camera,
  ScanLine,
  ImagePlus,
  FileCheck2,
  ShieldCheck,
  LockKeyhole,
  ArrowRight,
  Plus,
  X,
  Trash2,
  FileScan,
  Check,
  LoaderCircle,
} from "lucide-react";
import {
  documents,
  extractFields,
  selectedFields,
  emptyField,
  maxFields,
  type DocumentType,
  type Field,
} from "@/lib/vault/fields";
import { drawFrame, demo, recognize } from "@/lib/vault/ocr";
import SealPanel from "./seal-panel";
type Source = "empty" | "camera" | "reading" | "review";
const hints = [
  [ScanLine, "Read locally", "English text recognition runs in this tab."],
  [
    FileCheck2,
    "Check each field",
    "Correct mistakes and select only what you need.",
  ],
  [
    LockKeyhole,
    "Seal with consent",
    "Only approved fields go to your T3 vault. Testnet credits may apply.",
  ],
] as const;
export default function Scanner({ lock }: { lock?: (value: boolean) => void }) {
  const [mode, setMode] = useState<Source>("empty"),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(""),
    [sample, setSample] = useState(false);
  const [raw, setRaw] = useState(""),
    [type, setType] = useState<DocumentType>("generic"),
    [rows, setRows] = useState<Field[]>([]),
    [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null),
    task = useRef<AbortController | null>(null);
  const [canShoot, setCanShoot] = useState(false);
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }
  function reset() {
    task.current?.abort();
    task.current = null;
    stop();
    if (canvas.current) canvas.current.width = canvas.current.height = 1;
    setRaw("");
    setRows([]);
    setType("generic");
    setMode("empty");
    setError("");
    setConfirm(false);
    setSample(false);
    setCanShoot(false);
  }
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && video.current && !video.current.hidden) reset();
    };
    const leave = () => reset();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leave);
    return () => {
      task.current?.abort();
      stop();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  async function camera() {
    reset();
    const runner = new AbortController();
    task.current = runner;
    setMode("camera");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });
      if (runner.signal.aborted) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      video.current!.srcObject = media;
      await video.current!.play();
    } catch {
      if (runner.signal.aborted) return;
      reset();
      setError(
        "Camera unavailable. Allow camera access or choose an image instead.",
      );
    }
  }
  async function scan(input: File | "camera" | "demo") {
    if (
      input instanceof File &&
      (!["image/jpeg", "image/png", "image/webp"].includes(input.type) ||
        input.size > 10 * 1024 * 1024 ||
        !input.size)
    ) {
      setError("Choose a JPEG, PNG or WebP image up to 10 MB.");
      return;
    }
    task.current?.abort();
    const runner = new AbortController(),
      signal = runner.signal;
    task.current = runner;
    const el = canvas.current!;
    setError("");
    setSample(input === "demo");
    setMode("reading");
    setProgress("Preparing image…");
    const timeout = setTimeout(() => {
      if (task.current === runner) {
        reset();
        setError("Scan timed out. Try a smaller, brighter photo.");
      }
    }, 90000);
    try {
      if (input === "camera") {
        const cam = video.current!;
        drawFrame(el, cam, cam.videoWidth, cam.videoHeight);
        stop();
      } else if (input === "demo") {
        demo(el);
        setType("payslip");
      } else {
        const bitmap = await createImageBitmap(input);
        try {
          signal.throwIfAborted();
          drawFrame(el, bitmap, bitmap.width, bitmap.height);
        } finally {
          bitmap.close();
        }
      }
      setProgress("Loading English OCR…");
      const text = await recognize(el, signal, (n) =>
        setProgress("Reading on device · " + n + "%"),
      );
      if (signal.aborted) return;
      setRaw(text);
      setRows(extractFields(text));
      setMode("review");
      if (!text)
        setError(
          "No readable text. Retake the photo in good light or enter fields manually.",
        );
    } catch {
      if (!signal.aborted) {
        reset();
        setError(
          "Could not scan this image. Try a clear, upright photo or another file.",
        );
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  const picked = rows.filter((r) => r.selected).length;
  const edit = (index: number, patch: Partial<Field>) => {
    setError("");
    setRows(
      rows.map((row, i) =>
        i !== index
          ? row
          : {
              ...row,
              ...patch,
              ...("selected" in patch ? {} : { edited: true, selected: false }),
            },
      ),
    );
  };
  function review() {
    try {
      selectedFields(rows);
      if (!sample) {
        setConfirm(true);
        setError("");
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      <div className="v-grid">
        <section className="panel v-pane">
          <div className="v-row">
            <h2>
              <span>01</span> Capture
            </h2>
            {mode !== "empty" && !confirm && (
              <button className="link" onClick={reset}>
                <Trash2 /> {mode === "reading" ? "Cancel" : "Clear"}
              </button>
            )}
          </div>
          <div className="v-stage">
            <video
              ref={video}
              hidden={mode !== "camera"}
              playsInline
              muted
              autoPlay
              onLoadedData={() => setCanShoot(true)}
              aria-label="Camera preview"
            />
            <canvas
              ref={canvas}
              hidden={mode === "empty" || mode === "camera"}
              aria-label="Local document preview"
            />
            {mode === "empty" && (
              <div className="v-ghost" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <div className="v-sheet">
                  <div />
                  <div />
                  <div />
                  <div />
                  <div />
                  <b>
                    <Check />
                  </b>
                </div>
                <span />
              </div>
            )}
            {mode === "reading" && (
              <div className="v-reading" role="status">
                <LoaderCircle />
                {progress}
              </div>
            )}
          </div>
          {mode === "camera" && (
            <button
              className="primary"
              disabled={!canShoot}
              onClick={() => void scan("camera")}
            >
              <Camera />
              Capture &amp; scan
            </button>
          )}
          {mode === "empty" && (
            <>
              <input
                hidden
                ref={file}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Document image"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void scan(f);
                }}
              />
              <div className="v-buttons">
                <button className="primary" onClick={() => void camera()}>
                  <Camera />
                  Use camera
                </button>
                <button className="small" onClick={() => file.current?.click()}>
                  <ImagePlus />
                  Choose image
                </button>
              </div>
              <p className="v-format">JPEG, PNG or WebP · Up to 10 MB</p>
            </>
          )}
          {mode === "review" && (
            <details>
              <summary>OCR text · stays on device</summary>
              <pre>{raw || "No text found"}</pre>
            </details>
          )}
          {mode !== "review" && error && <p role="alert">{error}</p>}
        </section>
        {confirm ? (
          <SealPanel
            lock={lock}
            type={type}
            rows={rows}
            sample={sample}
            back={() => setConfirm(false)}
            reset={reset}
          />
        ) : (
          <section className="panel v-pane">
            <div className="v-row">
              <h2>
                <span>02</span> Review fields
              </h2>
              {mode === "review" && <small>{picked} selected</small>}
            </div>
            {mode !== "review" ? (
              <>
                <div className="v-list">
                  {hints.map(([Icon, title, body]) => (
                    <div key={title}>
                      <span>
                        <Icon />
                      </span>
                      <div>
                        <b>{title}</b>
                        <p>{body}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  className="v-sample"
                  disabled={mode !== "empty"}
                  onClick={() => void scan("demo")}
                >
                  <FileScan />
                  Try a sample payslip
                  <ArrowRight />
                </button>
                <p className="v-format">No sign-in or credits needed to scan</p>
              </>
            ) : (
              <>
                {sample && (
                  <p className="v-sample-note">
                    Sample only · Use your own photo to seal fields.
                  </p>
                )}
                <label className="v-kind">
                  Document type
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as DocumentType)}
                  >
                    {Object.entries(documents).map(([id, title]) => (
                      <option value={id} key={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                <p>Check OCR against the image. Edits deselect that field.</p>
                <div className="v-fields">
                  {rows.map((row, i) => (
                    <div key={i}>
                      <input
                        aria-label={"Include field " + (i + 1)}
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) =>
                          edit(i, { selected: e.target.checked })
                        }
                      />
                      <input
                        aria-label={"Field name " + (i + 1)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Field name"
                        value={row.label}
                        onChange={(e) => edit(i, { label: e.target.value })}
                      />
                      <input
                        aria-label={"Value " + (i + 1)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Value"
                        value={row.value}
                        onChange={(e) => edit(i, { value: e.target.value })}
                      />
                      <button
                        className="link"
                        aria-label={"Remove field " + (i + 1)}
                        onClick={() => {
                          setRows(rows.filter((_, j) => j !== i));
                          setError("");
                        }}
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="link v-add"
                  disabled={rows.length >= maxFields}
                  onClick={() => setRows([...rows, emptyField()])}
                >
                  <Plus />
                  Add field
                </button>
                {error && <p role="alert">{error}</p>}
                {sample ? (
                  <button onClick={reset} className="primary">
                    Scan another document <ArrowRight />
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={review}
                    disabled={!picked}
                  >
                    Review for vault <ArrowRight />
                  </button>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}
