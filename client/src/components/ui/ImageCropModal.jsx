import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, CropIcon, CheckIcon } from "./Icons.jsx";
import Spinner from "./Spinner.jsx";

const RATIOS = [
  { key: "free", label: "Free", value: null },
  { key: "1:1", label: "1:1", value: 1 },
  { key: "4:3", label: "4:3", value: 4 / 3 },
  { key: "16:9", label: "16:9", value: 16 / 9 },
  { key: "3:2", label: "3:2", value: 3 / 2 },
];

const MIN_SIZE = 0.08; // 8% minimum box dimension
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Interactive Touch + Mouse Image Cropper Modal (Free ratio or fixed presets).
 * Zero external dependencies — outputs a crisp cropped File ready for upload.
 */
export default function ImageCropModal({
  file,
  title = "Crop Image",
  onCancel,
  onConfirm,
}) {
  const [imgSrc, setImgSrc] = useState("");
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [ratioKey, setRatioKey] = useState("free");
  // Normalized crop rectangle in [0..1] coordinates relative to displayed image
  const [crop, setCrop] = useState({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
  const [processing, setProcessing] = useState(false);

  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const applyAspectRatio = (key) => {
    setRatioKey(key);
    const preset = RATIOS.find((r) => r.key === key);
    if (!preset || !preset.value || !naturalSize.w || !naturalSize.h) return;

    const imgAspect = naturalSize.w / naturalSize.h;
    const targetNormRatio = preset.value / imgAspect;
    let w = 0.82;
    let h = w / targetNormRatio;
    if (h > 0.86) {
      h = 0.86;
      w = h * targetNormRatio;
    }
    w = clamp(w, MIN_SIZE, 1);
    h = clamp(h, MIN_SIZE, 1);
    setCrop({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      w,
      h,
    });
  };

  const startDrag = (mode, e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = imgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      startCrop: { ...crop },
    };

    const onMove = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (ev.clientX - d.startX) / d.rect.width;
      const dy = (ev.clientY - d.startY) / d.rect.height;
      const sc = d.startCrop;
      const activeRatio = RATIOS.find((r) => r.key === ratioKey)?.value;
      const normRatio =
        activeRatio && naturalSize.w && naturalSize.h
          ? activeRatio / (naturalSize.w / naturalSize.h)
          : null;

      if (d.mode === "move") {
        setCrop({
          ...sc,
          x: clamp(sc.x + dx, 0, 1 - sc.w),
          y: clamp(sc.y + dy, 0, 1 - sc.h),
        });
        return;
      }

      let x = sc.x;
      let y = sc.y;
      let w = sc.w;
      let h = sc.h;

      if (d.mode.includes("e")) {
        w = clamp(sc.w + dx, MIN_SIZE, 1 - sc.x);
      }
      if (d.mode.includes("s")) {
        h = clamp(sc.h + dy, MIN_SIZE, 1 - sc.y);
      }
      if (d.mode.includes("w")) {
        const newX = clamp(sc.x + dx, 0, sc.x + sc.w - MIN_SIZE);
        w = sc.x + sc.w - newX;
        x = newX;
      }
      if (d.mode.includes("n")) {
        const newY = clamp(sc.y + dy, 0, sc.y + sc.h - MIN_SIZE);
        h = sc.y + sc.h - newY;
        y = newY;
      }

      if (normRatio) {
        h = w / normRatio;
        if (y + h > 1) {
          h = 1 - y;
          w = h * normRatio;
        }
        if (x + w > 1) {
          w = 1 - x;
          h = w / normRatio;
        }
      }

      setCrop({ x, y, w: Math.max(MIN_SIZE, w), h: Math.max(MIN_SIZE, h) });
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleConfirm = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize.w) return;
    setProcessing(true);
    try {
      const sx = Math.round(crop.x * naturalSize.w);
      const sy = Math.round(crop.y * naturalSize.h);
      const sw = Math.max(16, Math.round(crop.w * naturalSize.w));
      const sh = Math.max(16, Math.round(crop.h * naturalSize.h));

      // Cap max dimension at 1600px for fast loading & crisp clarity
      const scale = Math.min(1, 1600 / Math.max(sw, sh));
      const outW = Math.round(sw * scale);
      const outH = Math.round(sh * scale);

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.9)
      );
      const croppedFile = new File(
        [blob],
        `qurix-crop-${Date.now()}.jpg`,
        { type: "image/jpeg" }
      );
      await onConfirm(croppedFile, { width: outW, height: outH });
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => {
    if (!file) return undefined;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [file]);

  if (!file || typeof document === "undefined") return null;

  const cropPxW = Math.round(crop.w * naturalSize.w);
  const cropPxH = Math.round(crop.h * naturalSize.h);

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-2.5 backdrop-blur-xs sm:p-5">
      <div className="animate-modal-pop flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CropIcon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#0B1A4A]">{title}</h3>
              <p className="text-xs text-slate-500">
                Drag box or any corner handle • {cropPxW || "—"} × {cropPxH || "—"} px
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close cropper"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Aspect Ratio Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {RATIOS.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => applyAspectRatio(r.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                  ratioKey === r.key
                    ? "bg-[#0B1A4A] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setRatioKey("free");
              setCrop({ x: 0.04, y: 0.04, w: 0.92, h: 0.92 });
            }}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Reset
          </button>
        </div>

        {/* Interactive Crop Stage */}
        <div
          ref={stageRef}
          className="relative flex flex-1 select-none items-center justify-center overflow-hidden bg-slate-900 p-4"
        >
          {imgSrc && (
            <div className="relative inline-block max-h-[54vh] max-w-full">
              <img
                ref={imgRef}
                src={imgSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) =>
                  setNaturalSize({
                    w: e.currentTarget.naturalWidth,
                    h: e.currentTarget.naturalHeight,
                  })
                }
                className="pointer-events-none block max-h-[54vh] max-w-full object-contain"
              />

              {/* Dimmed overlay outside crop box */}
              <div
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                  boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.58)",
                  touchAction: "none",
                }}
                onPointerDown={(e) => startDrag("move", e)}
                className="absolute cursor-move border-2 border-white"
              >
                {/* Rule-of-thirds grid */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/25" />
                  ))}
                </div>

                {/* 4 Corner Drag Handles */}
                {[
                  { dir: "nw", cls: "-top-2.5 -left-2.5 cursor-nwse-resize" },
                  { dir: "ne", cls: "-top-2.5 -right-2.5 cursor-nesw-resize" },
                  { dir: "sw", cls: "-bottom-2.5 -left-2.5 cursor-nesw-resize" },
                  { dir: "se", cls: "-bottom-2.5 -right-2.5 cursor-nwse-resize" },
                ].map(({ dir, cls }) => (
                  <div
                    key={dir}
                    onPointerDown={(e) => startDrag(dir, e)}
                    style={{ touchAction: "none" }}
                    className={`absolute ${cls} h-6 w-6 rounded-full border-2 border-[#0B1A4A] bg-white shadow-md`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={processing || !naturalSize.w}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-all hover:from-blue-500 hover:to-blue-700 active:scale-[0.97] disabled:opacity-50"
          >
            {processing ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <CheckIcon className="h-4 w-4" />
            )}
            <span>{processing ? "Uploading..." : "Crop & Upload"}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
