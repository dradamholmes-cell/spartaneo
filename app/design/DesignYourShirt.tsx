"use client";

/**
 * Design Your Own Shirt — additive feature at /design.
 *
 * Picture in -> instant preview on the Bigfoot mannequin -> opacity / size /
 * position / rotation / shirt color / shirt size -> transparent 4500x5400
 * 300 DPI print PNG -> POST /api/design/printify (server-side Printify call;
 * the API token never reaches the browser).
 *
 * The mannequin is the existing fitting-room asset at
 * /environment/bigfoot-mannequin.webp (1024x1536), composited with the same
 * print-area geometry the fitting room uses (art x≈330→315, y=400,
 * w≈365→387, h=385). If that asset is missing (e.g. before the Cloudflare
 * migration carries it over), a drawn Bigfoot fallback keeps the tool usable.
 */

import {
  ChangeEvent,
  DragEvent,
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const PRINT = { x: 322, y: 400, w: 373, h: 385 };
const MANNEQUIN_SRC = "/environment/bigfoot-mannequin.webp";

const COLORS = [
  { name: "Black", hex: "#141414" },
  { name: "White", hex: "#f4f1ea" },
  { name: "Navy", hex: "#1d2a4a" },
  { name: "Forest", hex: "#1f3d2b" },
  { name: "Maroon", hex: "#5a1f24" },
  { name: "Sand", hex: "#c9b18c" },
] as const;

const SIZES = ["S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"] as const;
type ShirtSize = (typeof SIZES)[number];

// Leo's existing Spartaneo pricing pattern (black Gildan 5000, Printify Choice).
const PRICES: Record<ShirtSize, number> = {
  S: 14.68, M: 14.68, L: 14.68, XL: 14.68,
  "2XL": 16.77, "3XL": 17.91, "4XL": 18.47, "5XL": 18.46,
};

type Placement = {
  opacity: number; // 0..1
  scale: number; // design width / print-area width
  cx: number; // center x, 0..1 of print area
  cy: number; // center y, 0..1 of print area
  rotation: number; // degrees
};

const DEFAULT_PLACEMENT: Placement = {
  opacity: 1, scale: 0.85, cx: 0.5, cy: 0.5, rotation: 0,
};

function shirtPath(c: CanvasRenderingContext2D) {
  c.beginPath();
  c.moveTo(352, 356);
  c.quadraticCurveTo(512, 404, 672, 356);
  c.lineTo(756, 420);
  c.lineTo(716, 548);
  c.lineTo(688, 512);
  c.lineTo(700, 826);
  c.quadraticCurveTo(512, 856, 324, 826);
  c.lineTo(336, 512);
  c.lineTo(308, 548);
  c.lineTo(268, 420);
  c.closePath();
}

function drawFallbackBigfoot(c: CanvasRenderingContext2D) {
  c.save();
  const fur = "#2a1d12", furDark = "#1c130b", face = "#4a3421";
  c.fillStyle = fur;
  c.beginPath(); c.ellipse(420, 1180, 92, 300, 0.06, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(604, 1180, 92, 300, -0.06, 0, Math.PI * 2); c.fill();
  c.fillStyle = furDark;
  c.beginPath(); c.ellipse(398, 1472, 118, 44, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(626, 1472, 118, 44, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = fur;
  c.beginPath(); c.ellipse(238, 760, 74, 360, 0.16, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(786, 760, 74, 360, -0.16, 0, Math.PI * 2); c.fill();
  c.fillStyle = face;
  c.beginPath(); c.ellipse(196, 1108, 52, 66, 0.2, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(828, 1108, 52, 66, -0.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = fur;
  c.beginPath(); c.ellipse(512, 640, 252, 360, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(512, 238, 138, 158, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(392, 196, 40, 58, -0.4, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(632, 196, 40, 58, 0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = face;
  c.beginPath(); c.ellipse(512, 262, 88, 104, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = furDark;
  c.beginPath(); c.ellipse(512, 196, 92, 44, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#8bff28";
  c.beginPath(); c.ellipse(478, 238, 11, 14, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(546, 238, 11, 14, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = furDark; c.lineWidth = 9; c.lineCap = "round";
  c.beginPath(); c.moveTo(472, 318); c.quadraticCurveTo(512, 338, 552, 318); c.stroke();
  c.restore();
}

function drawDesign(
  c: CanvasRenderingContext2D,
  img: HTMLImageElement,
  p: Placement,
  area: { x: number; y: number; w: number; h: number },
) {
  const w = area.w * p.scale;
  const h = w * (img.naturalHeight / img.naturalWidth);
  c.save();
  c.globalAlpha = p.opacity;
  c.translate(area.x + area.w * p.cx, area.y + area.h * p.cy);
  c.rotate((p.rotation * Math.PI) / 180);
  c.drawImage(img, -w / 2, -h / 2, w, h);
  c.restore();
}

// --- PNG 300 DPI: insert a pHYs chunk (11811 px/m) after IHDR ---
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let k = 0; k < 8; k++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function withDpi300(png: Uint8Array): Uint8Array {
  const ppm = 11811; // 300 dpi
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  dv.setUint32(8, ppm);
  dv.setUint32(12, ppm);
  chunk[16] = 1; // unit: metre
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const ihdrEnd = 8 + 4 + 4 + 13 + 4;
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, ihdrEnd), 0);
  out.set(chunk, ihdrEnd);
  out.set(png.subarray(ihdrEnd), ihdrEnd + chunk.length);
  return out;
}

export default function DesignYourShirt() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mannequinRef = useRef<HTMLImageElement | null>(null);
  const designRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  const [fileName, setFileName] = useState("");
  const [hasDesign, setHasDesign] = useState(false);
  const [placement, setPlacement] = useState<Placement>(DEFAULT_PLACEMENT);
  const [color, setColor] = useState<(typeof COLORS)[number]>(COLORS[0]);
  const [size, setSize] = useState<ShirtSize>("L");
  const [isDragOver, setIsDragOver] = useState(false);
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, 1024, 1536);
    if (mannequinRef.current) ctx.drawImage(mannequinRef.current, 0, 0, 1024, 1536);
    else drawFallbackBigfoot(ctx);

    ctx.save();
    shirtPath(ctx);
    ctx.clip();
    if (color.name !== "Black" || !mannequinRef.current) {
      ctx.globalAlpha = mannequinRef.current ? 0.78 : 1;
      ctx.fillStyle = color.hex;
      ctx.fillRect(240, 330, 560, 560);
      ctx.globalAlpha = 1;
    }
    const shade = ctx.createLinearGradient(300, 0, 724, 0);
    shade.addColorStop(0, "rgba(0,0,0,.38)");
    shade.addColorStop(0.22, "rgba(0,0,0,0)");
    shade.addColorStop(0.78, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,.38)");
    ctx.fillStyle = shade;
    ctx.fillRect(240, 330, 560, 560);
    if (designRef.current) drawDesign(ctx, designRef.current, placement, PRINT);
    ctx.restore();

    if (!designRef.current) {
      ctx.save();
      ctx.strokeStyle = "rgba(246,237,220,.45)";
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.strokeRect(PRINT.x + 26, PRINT.y + 26, PRINT.w - 52, PRINT.h - 52);
      ctx.fillStyle = "rgba(246,237,220,.75)";
      ctx.font = "900 34px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("YOUR ART", 512, PRINT.y + PRINT.h / 2 - 8);
      ctx.font = "700 22px Arial, sans-serif";
      ctx.fillStyle = "rgba(246,237,220,.5)";
      ctx.fillText("goes here", 512, PRINT.y + PRINT.h / 2 + 30);
      ctx.restore();
    }
  }, [placement, color]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => { mannequinRef.current = img; draw(); };
    img.onerror = () => { mannequinRef.current = null; draw(); };
    img.src = MANNEQUIN_SRC;
    // draw is stable enough for the one-time asset load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadFile = useCallback((file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setStatus("That file type won't print. Use a PNG, JPG or WebP.");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      designRef.current = img;
      setFileName(file.name);
      setHasDesign(true);
      setStatus("On the shirt. Drag it into place, then send it to print.");
      draw();
    };
    img.onerror = () => setStatus("Couldn't read that picture. Try another file.");
    img.src = url;
  }, [draw]);

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    loadFile(e.target.files?.[0]);
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setIsDragOver(false);
    loadFile(e.dataTransfer.files?.[0]);
  }

  function stagePoint(e: ReactPointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1024,
      y: ((e.clientY - r.top) / r.height) * 1536,
    };
  }
  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!designRef.current) return;
    const p = stagePoint(e);
    dragRef.current = {
      dx: p.x - (PRINT.x + PRINT.w * placement.cx),
      dy: p.y - (PRINT.y + PRINT.h * placement.cy),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current) return;
    const p = stagePoint(e);
    const cx = Math.min(1, Math.max(0, (p.x - dragRef.current.dx - PRINT.x) / PRINT.w));
    const cy = Math.min(1, Math.max(0, (p.y - dragRef.current.dy - PRINT.y) / PRINT.h));
    setPlacement((prev) => ({ ...prev, cx, cy }));
  }

  const renderPrintPng = useCallback((): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const img = designRef.current;
      if (!img) { reject(new Error("no design")); return; }
      const c = document.createElement("canvas");
      c.width = 4500;
      c.height = 5400;
      const g = c.getContext("2d");
      if (!g) { reject(new Error("no canvas")); return; }
      drawDesign(g, img, placement, { x: 0, y: 0, w: 4500, h: 5400 });
      c.toBlob((blob) => {
        if (!blob) { reject(new Error("export failed")); return; }
        blob.arrayBuffer().then(
          (buf) => resolve(new Blob([withDpi300(new Uint8Array(buf)) as BlobPart], { type: "image/png" })),
          reject,
        );
      }, "image/png");
    });
  }, [placement]);

  async function onDownload() {
    if (!hasDesign) { setStatus("Drop a picture in first — then the print file is yours."); return; }
    try {
      const blob = await renderPrintPng();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "spartaneo-design-4500x5400.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setStatus("Print file downloaded. Transparent 4500×5400 PNG at 300 DPI.");
    } catch {
      setStatus("Export hit a snag. Try again.");
    }
  }

  async function onSendToPrint() {
    if (!hasDesign) { setStatus("Drop a picture in first — Bigfoot needs something to wear."); return; }
    setSending(true);
    setStatus("Sending your design to Printify…");
    try {
      const blob = await renderPrintPng();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
      }
      const res = await fetch("/api/design/printify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: "spartaneo-custom-design.png",
          imageBase64: btoa(bin),
          title: "Custom Spartaneo Shirt",
          color: color.name,
          size,
          placement: {
            x: placement.cx, y: placement.cy, scale: placement.scale,
            angle: placement.rotation, opacity: placement.opacity,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.storefrontUrl) {
        setStatus("It's live. Taking you to your shirt…");
        window.location.href = data.storefrontUrl;
        return;
      }
      if (data.code === "printify_not_configured") {
        setStatus("Send-to-print isn't switched on yet — Leo still needs to plug in the Printify API token. Your print file download works right now.");
      } else {
        setStatus("Printify didn't take it this time. Download the print file and try again in a bit.");
      }
    } catch {
      setStatus("Send-to-print hit a snag. The print-file download works right now.");
    } finally {
      setSending(false);
    }
  }

  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    display: string,
    apply: (v: number) => void,
  ) => (
    <div className="dys-row">
      <label>{label}</label>
      <input
        type="range" min={min} max={max} value={value}
        aria-label={label}
        onChange={(e) => apply(Number(e.target.value))}
      />
      <output>{display}</output>
    </div>
  );

  return (
    <div className="dys-grid">
      <style>{`
        .dys-grid { display: grid; grid-template-columns: minmax(0,.92fr) minmax(360px,1.08fr); gap: 28px; align-items: start; }
        .dys-panel { border: 1px solid #403325; background: #141210; padding: clamp(20px,3vw,34px); }
        .dys-step { margin: 26px 0 14px; color: #f1963a; font-size: 11px; font-weight: 900; letter-spacing: .16em; text-transform: uppercase; }
        .dys-step:first-child { margin-top: 0; }
        .dys-drop { min-height: 150px; border: 1px dashed rgba(246,237,220,.4); background: #0e0d0b; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; cursor: pointer; padding: 20px; }
        .dys-drop:hover, .dys-drop.is-drag { border-color: #ef8b22; background: #171310; }
        .dys-drop strong { font-size: 15px; letter-spacing: .08em; text-transform: uppercase; }
        .dys-drop span { color: #8d867a; font-size: 12px; line-height: 1.5; }
        .dys-drop input { position: absolute; opacity: 0; pointer-events: none; }
        .dys-row { display: flex; align-items: center; gap: 14px; margin: 14px 0; }
        .dys-row label { flex: 0 0 118px; font-size: 11px; font-weight: 900; letter-spacing: .12em; text-transform: uppercase; color: #b4a894; }
        .dys-row output { flex: 0 0 58px; text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
        .dys-row input[type=range] { flex: 1; accent-color: #ef8b22; height: 28px; cursor: pointer; }
        .dys-swatches, .dys-sizes { display: flex; gap: 10px; flex-wrap: wrap; }
        .dys-swatch { width: 44px; height: 44px; border: 2px solid rgba(246,237,220,.25); cursor: pointer; padding: 0; }
        .dys-swatch[aria-pressed=true] { border-color: #ef8b22; outline: 2px solid rgba(239,139,34,.45); outline-offset: 2px; }
        .dys-sizes button { min-width: 52px; min-height: 44px; border: 1px solid rgba(246,237,220,.25); background: #0e0d0b; color: #f6eddc; font-weight: 900; font-size: 12px; letter-spacing: .06em; cursor: pointer; padding: 8px 10px; }
        .dys-sizes button[aria-pressed=true] { background: #ef8b22; border-color: #ef8b22; color: #120d08; }
        .dys-price { color: #b4a894; font-size: 13px; margin-top: 12px; line-height: 1.6; }
        .dys-price b { color: #f6eddc; }
        .dys-actions { display: grid; gap: 10px; margin-top: 30px; }
        .dys-btn { min-height: 54px; border: 1px solid #ef8b22; background: #ef8b22; color: #120d08; font-weight: 900; letter-spacing: .08em; font-size: 13px; text-transform: uppercase; cursor: pointer; padding: 12px 18px; }
        .dys-btn:hover { background: #f1963a; }
        .dys-btn.secondary { background: transparent; color: #f6eddc; border-color: rgba(246,237,220,.35); }
        .dys-btn:disabled { opacity: .45; cursor: default; }
        .dys-status { margin-top: 16px; color: #b4a894; font-size: 13px; line-height: 1.6; min-height: 20px; }
        .dys-fineprint { color: #7f796e; font-size: 12px; line-height: 1.6; margin-top: 14px; }
        .dys-stage-panel { position: sticky; top: 20px; }
        .dys-stage-head { display: flex; justify-content: space-between; gap: 16px; align-items: baseline; margin-bottom: 14px; }
        .dys-stage-head .dys-step { margin: 0; }
        .dys-stage-head span { color: #b4a894; font-size: 11px; font-weight: 900; letter-spacing: .16em; }
        .dys-stage { background: radial-gradient(circle at 50% 34%, #2b241b, #100e0c 68%); border: 1px solid rgba(246,237,220,.12); overflow: hidden; }
        .dys-stage canvas { display: block; width: 100%; height: auto; touch-action: none; cursor: grab; }
        .dys-stage canvas:active { cursor: grabbing; }
        .dys-caption { display: flex; justify-content: space-between; gap: 14px; margin-top: 14px; font-family: Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif; font-size: 22px; letter-spacing: .04em; }
        .dys-caption span:last-child { color: #f1963a; }
        .dys-hint { color: #847d72; font-size: 12px; line-height: 1.6; margin-top: 10px; }
        @media (max-width: 900px) {
          .dys-grid { grid-template-columns: 1fr; }
          .dys-stage-panel { position: static; order: -1; }
          .dys-row label { flex-basis: 96px; }
        }
      `}</style>

      <section className="dys-panel" aria-label="Design controls">
        <p className="dys-step">1 · Drop your picture</p>
        <label
          className={`dys-drop${isDragOver ? " is-drag" : ""}`}
          onDragEnter={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={onDrop}
        >
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPick} />
          <strong>{fileName || "Drop / choose a picture"}</strong>
          <span>PNG, JPG or WebP. Transparent PNGs print cleanest — no white box.</span>
        </label>

        <p className="dys-step">2 · Make it yours</p>
        {slider("Opacity", Math.round(placement.opacity * 100), 5, 100,
          `${Math.round(placement.opacity * 100)}%`,
          (v) => setPlacement((p) => ({ ...p, opacity: v / 100 })))}
        {slider("Size", Math.round(placement.scale * 100), 15, 140,
          `${Math.round(placement.scale * 100)}%`,
          (v) => setPlacement((p) => ({ ...p, scale: v / 100 })))}
        {slider("Left / right", Math.round(placement.cx * 100), 0, 100,
          `${Math.round(placement.cx * 100)}%`,
          (v) => setPlacement((p) => ({ ...p, cx: v / 100 })))}
        {slider("Up / down", Math.round(placement.cy * 100), 0, 100,
          `${Math.round(placement.cy * 100)}%`,
          (v) => setPlacement((p) => ({ ...p, cy: v / 100 })))}
        {slider("Rotation", placement.rotation, -45, 45,
          `${placement.rotation}°`,
          (v) => setPlacement((p) => ({ ...p, rotation: v })))}

        <p className="dys-step">3 · Shirt color</p>
        <div className="dys-swatches" role="group" aria-label="Shirt color">
          {COLORS.map((c) => (
            <button
              key={c.name} type="button" className="dys-swatch" title={c.name}
              aria-label={`${c.name} shirt`} aria-pressed={c.name === color.name}
              style={{ background: c.hex }} onClick={() => setColor(c)}
            />
          ))}
        </div>

        <p className="dys-step">4 · Shirt size</p>
        <div className="dys-sizes" role="group" aria-label="Shirt size">
          {SIZES.map((s) => (
            <button
              key={s} type="button" aria-pressed={s === size}
              onClick={() => setSize(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <p className="dys-price">
          Gildan 5000 heavy cotton tee · <b>${PRICES[size].toFixed(2)}</b> for{" "}
          <b>{size}</b> · printed on demand by Printify
        </p>

        <div className="dys-actions">
          <button className="dys-btn" type="button" disabled={sending} onClick={onSendToPrint}>
            Send to print →
          </button>
          <button className="dys-btn secondary" type="button" onClick={onDownload}>
            Download print file (4500×5400 PNG)
          </button>
          <button
            className="dys-btn secondary" type="button"
            onClick={() => { setPlacement(DEFAULT_PLACEMENT); setStatus("Placement reset."); }}
          >
            Reset placement
          </button>
        </div>
        <p className="dys-status" role="status">{status}</p>
        <p className="dys-fineprint">
          Your picture never leaves your browser until you hit “Send to print.”
          The print file is a transparent 4500×5400 PNG at 300 DPI, exactly as
          positioned above.
        </p>
      </section>

      <section className="dys-panel dys-stage-panel" aria-label="Live preview">
        <div className="dys-stage-head">
          <p className="dys-step">Now wearing · your design</p>
          <span>OGB / 002</span>
        </div>
        <div
          className="dys-stage"
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
        >
          <canvas
            ref={canvasRef}
            width={1024}
            height={1536}
            aria-label="Bigfoot mannequin wearing your design. Drag the design to move it."
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => { dragRef.current = null; }}
            onPointerCancel={() => { dragRef.current = null; }}
          />
        </div>
        <div className="dys-caption">
          <span>ONE BIGFOOT.</span>
          <span>YOUR BAD IDEA.</span>
        </div>
        <p className="dys-hint">
          Drag the design right on the shirt to place it. Bigfoot is a visual
          preview — the print file and product page show the exact print
          placement.
        </p>
      </section>
    </div>
  );
}
