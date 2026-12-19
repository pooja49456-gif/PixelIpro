import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Loader2,
  MoveHorizontal,
  RotateCcw,
  RotateCw,
  Undo2,
  X,
} from 'lucide-react';
import { CROP_RATIOS, FORMAT_META } from '../data/presets';
import type { CropRect, ImageItem, ImageTransforms } from '../types/image';
import { formatBytes, getSavingsPercent, getTransformedDimensions } from '../utils/imageEngine';

type PreviewMode = 'compare' | 'side-by-side' | 'after' | 'before';

interface PreviewStageProps {
  item: ImageItem;
  isProcessing: boolean;
  onUpdateTransforms: (updater: (prev: ImageTransforms) => ImageTransforms) => void;
  onResetAll: () => void;
}

const DEFAULT_CROP: CropRect = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };

export function PreviewStage({
  item,
  isProcessing,
  onUpdateTransforms,
  onResetAll,
}: PreviewStageProps) {
  const [viewMode, setViewMode] = useState<PreviewMode>('compare');
  const [splitPos, setSplitPos] = useState(50);
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Crop editing state
  const [cropMode, setCropMode] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRect>(DEFAULT_CROP);
  const [cropAspect, setCropAspect] = useState<number | null>(null);
  const [rotatedPreviewUrl, setRotatedPreviewUrl] = useState<string>(item.originalUrl);

  const compareRef = useRef<HTMLDivElement>(null);
  const cropContainerRef = useRef<HTMLDivElement>(null);
  const cropDragRef = useRef<{
    type: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    startCrop: CropRect;
  } | null>(null);

  // Reset crop mode when switching active image
  useEffect(() => {
    setCropMode(false);
    setSplitPos(50);
  }, [item.id]);

  // Build rotated/flipped base URL when crop mode is opened so crop coordinates map 1:1
  useEffect(() => {
    if (!cropMode) return;
    let active = true;
    let createdUrl: string | null = null;
    const { rotation, flipH, flipV } = item.transforms;
    if (rotation === 0 && !flipH && !flipV) {
      setRotatedPreviewUrl(item.originalUrl);
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (!active) return;
      const rot = ((rotation % 360) + 360) % 360;
      const swapped = rot === 90 || rot === 270;
      const w = swapped ? img.naturalHeight : img.naturalWidth;
      const h = swapped ? img.naturalWidth : img.naturalHeight;
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(h * scale));
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      const dw = swapped ? c.height : c.width;
      const dh = swapped ? c.width : c.height;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      c.toBlob((blob) => {
        if (!active || !blob) return;
        createdUrl = URL.createObjectURL(blob);
        setRotatedPreviewUrl(createdUrl);
      }, 'image/png');
    };
    img.src = item.originalUrl;

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [cropMode, item.originalUrl, item.transforms.rotation, item.transforms.flipH, item.transforms.flipV]);

  // Split slider pointer handling
  useEffect(() => {
    if (!draggingSplit) return;
    const handleMove = (e: PointerEvent) => {
      if (!compareRef.current) return;
      const rect = compareRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPos(Math.max(0, Math.min(100, pct)));
    };
    const handleUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingSplit]);

  // Crop drag handling
  useEffect(() => {
    if (!cropMode) return;
    const getBaseDims = () => getTransformedDimensions(item.originalWidth, item.originalHeight, { ...item.transforms, crop: null });

    const handleMove = (e: PointerEvent) => {
      const drag = cropDragRef.current;
      const el = cropContainerRef.current;
      if (!drag || !el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - drag.startX) / rect.width;
      const dy = (e.clientY - drag.startY) / rect.height;
      const s = drag.startCrop;
      const minSize = 0.06;

      if (drag.type === 'move') {
        const nx = Math.max(0, Math.min(1 - s.width, s.x + dx));
        const ny = Math.max(0, Math.min(1 - s.height, s.y + dy));
        setDraftCrop({ ...s, x: nx, y: ny });
        return;
      }

      const { width: baseW, height: baseH } = getBaseDims();
      const imgAspect = baseW / baseH;

      let x1 = s.x;
      let y1 = s.y;
      let x2 = s.x + s.width;
      let y2 = s.y + s.height;

      if (drag.type === 'nw' || drag.type === 'sw') x1 = Math.max(0, Math.min(x2 - minSize, s.x + dx));
      if (drag.type === 'ne' || drag.type === 'se') x2 = Math.min(1, Math.max(x1 + minSize, s.x + s.width + dx));
      if (drag.type === 'nw' || drag.type === 'ne') y1 = Math.max(0, Math.min(y2 - minSize, s.y + dy));
      if (drag.type === 'sw' || drag.type === 'se') y2 = Math.min(1, Math.max(y1 + minSize, s.y + s.height + dy));

      let w = x2 - x1;
      let h = y2 - y1;

      if (cropAspect) {
        // normalized height = w * imgAspect / cropAspect
        h = (w * imgAspect) / cropAspect;
        if (drag.type === 'nw' || drag.type === 'ne') {
          y1 = y2 - h;
          if (y1 < 0) {
            y1 = 0;
            h = y2;
            w = (h * cropAspect) / imgAspect;
            if (drag.type === 'nw') x1 = x2 - w;
            else x2 = x1 + w;
          }
        } else {
          if (y1 + h > 1) {
            h = 1 - y1;
            w = (h * cropAspect) / imgAspect;
            if (drag.type === 'sw') x1 = x2 - w;
            else x2 = x1 + w;
          }
        }
        w = Math.max(minSize, Math.min(1, w));
        h = Math.max(minSize, Math.min(1, h));
        if (x1 < 0) x1 = 0;
        if (y1 < 0) y1 = 0;
        if (x1 + w > 1) w = 1 - x1;
        if (y1 + h > 1) h = 1 - y1;
      }

      setDraftCrop({ x: x1, y: y1, width: w, height: h });
    };

    const handleUp = () => {
      cropDragRef.current = null;
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [cropMode, cropAspect, item.originalWidth, item.originalHeight, item.transforms]);

  const startCropDrag = (
    e: React.PointerEvent,
    type: 'move' | 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    cropDragRef.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...draftCrop },
    };
  };

  const applyAspectRatio = (ratio: number | null) => {
    setCropAspect(ratio);
    if (!ratio) return;
    const baseDims = getTransformedDimensions(item.originalWidth, item.originalHeight, {
      ...item.transforms,
      crop: null,
    });
    const imgAspect = baseDims.width / baseDims.height;
    let w = 0.84;
    let h = (w * imgAspect) / ratio;
    if (h > 0.84) {
      h = 0.84;
      w = (h * ratio) / imgAspect;
    }
    setDraftCrop({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      width: Math.min(1, w),
      height: Math.min(1, h),
    });
  };

  const openCrop = () => {
    setDraftCrop(item.transforms.crop || DEFAULT_CROP);
    setCropAspect(null);
    setCropMode(true);
  };

  const applyCrop = () => {
    onUpdateTransforms((prev) => ({ ...prev, crop: draftCrop }));
    setCropMode(false);
  };

  const clearCrop = () => {
    onUpdateTransforms((prev) => ({ ...prev, crop: null }));
    setCropMode(false);
  };

  const processed = item.processed;
  const savings = processed ? getSavingsPercent(item.originalSize, processed.size) : 0;
  const hasTransforms =
    item.transforms.rotation !== 0 ||
    item.transforms.flipH ||
    item.transforms.flipV ||
    item.transforms.crop !== null;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        {/* View Mode Segmented Control */}
        <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {([
            { id: 'compare', label: 'Compare', icon: MoveHorizontal },
            { id: 'side-by-side', label: 'Split', icon: Columns2 },
            { id: 'after', label: 'After', icon: null },
            { id: 'before', label: 'Before', icon: null },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setCropMode(false);
                setViewMode(m.id);
              }}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === m.id && !cropMode
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {m.icon && <m.icon className="h-3.5 w-3.5" />}
              {m.label}
            </button>
          ))}
        </div>

        {/* Transform Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onUpdateTransforms((p) => ({ ...p, rotation: (p.rotation + 270) % 360 }))
            }
            title="Rotate 90° left"
            aria-label="Rotate left"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateTransforms((p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))
            }
            title="Rotate 90° right"
            aria-label="Rotate right"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateTransforms((p) => ({ ...p, flipH: !p.flipH }))}
            title="Flip horizontal"
            aria-label="Flip horizontal"
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              item.transforms.flipH
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateTransforms((p) => ({ ...p, flipV: !p.flipV }))}
            title="Flip vertical"
            aria-label="Flip vertical"
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              item.transforms.flipV
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            <FlipVertical2 className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

          <button
            type="button"
            onClick={() => (cropMode ? setCropMode(false) : openCrop())}
            className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              cropMode || item.transforms.crop
                ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            <Crop className="h-3.5 w-3.5" />
            Crop
          </button>

          <button
            type="button"
            onClick={onResetAll}
            title="Reset image & settings"
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="checkerboard relative flex min-h-[340px] flex-1 items-center justify-center overflow-hidden p-4 sm:min-h-[420px] sm:p-6">
        {isProcessing && (
          <div className="pointer-events-none absolute right-4 top-4 z-20 inline-flex items-center gap-2 rounded-lg bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm dark:bg-slate-100/90 dark:text-slate-900">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Optimizing...
          </div>
        )}

        {cropMode ? (
          <div className="flex w-full flex-col items-center gap-4">
            <div
              ref={cropContainerRef}
              className="relative inline-block max-h-[440px] select-none overflow-hidden rounded-lg shadow-md"
            >
              <img
                src={rotatedPreviewUrl}
                alt="Crop preview"
                draggable={false}
                className="block max-h-[440px] max-w-full object-contain"
              />
              {/* Dark overlay mask around crop area */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: 'rgba(15, 23, 42, 0.55)',
                  clipPath: `polygon(
                    0% 0%, 0% 100%, ${draftCrop.x * 100}% 100%,
                    ${draftCrop.x * 100}% ${draftCrop.y * 100}%,
                    ${(draftCrop.x + draftCrop.width) * 100}% ${draftCrop.y * 100}%,
                    ${(draftCrop.x + draftCrop.width) * 100}% ${(draftCrop.y + draftCrop.height) * 100}%,
                    ${draftCrop.x * 100}% ${(draftCrop.y + draftCrop.height) * 100}%,
                    ${draftCrop.x * 100}% 100%, 100% 100%, 100% 0%
                  )`,
                }}
              />
              {/* Draggable crop box */}
              <div
                onPointerDown={(e) => startCropDrag(e, 'move')}
                style={{
                  left: `${draftCrop.x * 100}%`,
                  top: `${draftCrop.y * 100}%`,
                  width: `${draftCrop.width * 100}%`,
                  height: `${draftCrop.height * 100}%`,
                }}
                className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_rgba(37,99,235,0.85)]"
              >
                {/* Rule of thirds grid */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/25" />
                  ))}
                </div>
                {/* 4 corner handles */}
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <button
                    key={corner}
                    type="button"
                    aria-label={`Resize crop ${corner}`}
                    onPointerDown={(e) => startCropDrag(e, corner)}
                    className={`absolute h-4 w-4 rounded-sm border-2 border-blue-600 bg-white shadow ${
                      corner === 'nw' ? '-left-2 -top-2 cursor-nwse-resize' : ''
                    } ${corner === 'ne' ? '-right-2 -top-2 cursor-nesw-resize' : ''} ${
                      corner === 'sw' ? '-bottom-2 -left-2 cursor-nesw-resize' : ''
                    } ${corner === 'se' ? '-bottom-2 -right-2 cursor-nwse-resize' : ''}`}
                  />
                ))}
              </div>
            </div>

            {/* Crop action bar */}
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-1 pr-2 border-r border-slate-200 dark:border-slate-700">
                {CROP_RATIOS.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => applyAspectRatio(r.value)}
                    className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                      cropAspect === r.value
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              {item.transforms.crop && (
                <button
                  type="button"
                  onClick={clearCrop}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  Clear crop
                </button>
              )}
              <button
                type="button"
                onClick={() => setCropMode(false)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={applyCrop}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Check className="h-3.5 w-3.5" />
                Apply Crop
              </button>
            </div>
          </div>
        ) : viewMode === 'side-by-side' ? (
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-[320px] w-full items-center justify-center overflow-hidden rounded-lg bg-slate-200/40 p-2 dark:bg-slate-800/40">
                <img
                  src={item.originalUrl}
                  alt={`Original ${item.name}`}
                  className="max-h-full max-w-full rounded object-contain shadow-sm"
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                Before · {item.originalWidth}×{item.originalHeight} · {formatBytes(item.originalSize)}
              </span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-[320px] w-full items-center justify-center overflow-hidden rounded-lg bg-slate-200/40 p-2 dark:bg-slate-800/40">
                <img
                  src={processed?.url || item.originalUrl}
                  alt={`Processed ${item.name}`}
                  className="max-h-full max-w-full rounded object-contain shadow-sm"
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {processed
                  ? `After · ${processed.width}×${processed.height} · ${formatBytes(processed.size)}`
                  : 'Waiting...'}
              </span>
            </div>
          </div>
        ) : viewMode === 'before' ? (
          <img
            src={item.originalUrl}
            alt={`Original ${item.name}`}
            className="max-h-[460px] max-w-full rounded-lg object-contain shadow-md"
          />
        ) : viewMode === 'after' ? (
          <img
            src={processed?.url || item.originalUrl}
            alt={`Processed ${item.name}`}
            className="max-h-[460px] max-w-full rounded-lg object-contain shadow-md"
          />
        ) : (
          /* Interactive Before / After Compare Slider */
          <div
            ref={compareRef}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = ((e.clientX - rect.left) / rect.width) * 100;
              setSplitPos(Math.max(0, Math.min(100, pct)));
              setDraggingSplit(true);
            }}
            className="relative inline-flex max-h-[460px] max-w-full cursor-ew-resize select-none overflow-hidden rounded-lg shadow-md"
          >
            {/* Base layer: Processed (After) */}
            <img
              src={processed?.url || item.originalUrl}
              alt={`Processed ${item.name}`}
              draggable={false}
              className="block max-h-[460px] max-w-full object-contain"
            />
            {/* Top clipped layer: Original (Before) */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
            >
              <img
                src={item.originalUrl}
                alt={`Original ${item.name}`}
                draggable={false}
                className="h-full w-full object-contain"
              />
            </div>

            {/* Subtle Before / After corner labels */}
            <span className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/75 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              Before
            </span>
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-md bg-blue-600/85 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              After
            </span>

            {/* Vertical Divider Handle */}
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(15,23,42,0.5)]"
              style={{ left: `${splitPos}%` }}
            >
              <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-lg">
                <MoveHorizontal className="h-4 w-4" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Metrics Strip (Unboxed tabular typography) */}
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-4 sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Original</p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatBytes(item.originalSize)}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {item.originalWidth}×{item.originalHeight} · {item.originalFormat}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Output</p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-blue-600 dark:text-blue-400">
            {processed ? formatBytes(processed.size) : '—'}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {processed
              ? `${processed.width}×${processed.height} · ${FORMAT_META[processed.format].label}`
              : 'Ready'}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Size change</p>
          {processed ? (
            <>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                  savings > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : savings < 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {savings > 0
                  ? `−${savings.toFixed(1)}% saved`
                  : savings < 0
                    ? `+${Math.abs(savings).toFixed(1)}% larger`
                    : '0% unchanged'}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                Quality {processed.qualityUsed}% · {processed.elapsedMs}ms
              </p>
            </>
          ) : (
            <p className="mt-0.5 font-mono text-sm text-slate-400">—</p>
          )}
        </div>

        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Metadata</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {processed?.exifRemoved
              ? 'EXIF removed'
              : item.hasExif
                ? 'EXIF detected'
                : 'No EXIF found'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {hasTransforms ? 'Edited' : 'Original geometry'}
          </p>
        </div>
      </div>

      {/* Contextual Target Note */}
      {processed?.targetNote && (
        <div
          className={`border-t px-4 py-2.5 text-xs font-medium ${
            processed.targetHit === false
              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300'
              : 'border-blue-200 bg-blue-50/70 text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300'
          }`}
        >
          {processed.targetNote}
        </div>
      )}
    </div>
  );
}
