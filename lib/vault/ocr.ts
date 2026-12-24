const maxEdge = 2300;
export function drawFrame(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
) {
  if (!width || !height || width * height > 48000000)
    throw Error("Invalid dimensions");
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
}
export function demo(canvas: HTMLCanvasElement) {
  canvas.width = 1320;
  canvas.height = 810;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "white";
  c.fillRect(0, 0, 1320, 810);
  c.fillStyle = "#161427";
  c.font = "bold 66px Arial";
  c.fillText("SAMPLE PAYSLIP", 80, 120);
  c.font = "50px Arial";
  [
    "Employee: Maya Chen",
    "Employer: Example Labs",
    "Gross pay: 5000.00",
    "Total deductions: 800.00",
    "Net pay: 4200.00",
  ].forEach((s, i) => c.fillText(s, 80, 257 + i * 105));
}
export async function recognize(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const { createWorker, OEM } = await import("tesseract.js");
  signal.throwIfAborted();
  const dir = location.origin + "/vault-assets";
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: dir + "/worker.min.js",
    corePath: dir,
    langPath: dir,
    cacheMethod: "none",
    workerBlobURL: false,
    gzip: true,
    errorHandler: () => {},
    logger: (m) => {
      if (m.status === "recognizing text" && !signal.aborted)
        progress(Math.round(m.progress * 100));
    },
  });
  const stop = () => {
    void worker.terminate();
  };
  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    const result = await worker.recognize(canvas);
    return result.data.text.trim();
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
