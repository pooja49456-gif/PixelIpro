import { useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  FolderArchive,
  Loader2,
  Play,
  Share2,
  Trash2,
} from 'lucide-react';
import { FILE_SIZE_PRESETS, FORMAT_META, PIXEL_PRESETS } from '../data/presets';
import type {
  BatchOptions,
  FitMode,
  ImageItem,
  OutputFormat,
} from '../types/image';
import {
  downloadBlob,
  downloadImagesAsZip,
  formatBytes,
  getSavingsPercent,
} from '../utils/imageEngine';
import { shareFileSmart } from '../utils/nativeFiles';
import { exportImagesToPdf } from '../utils/pdfExport';
import { DropZone } from './DropZone';

interface BatchWorkspaceProps {
  items: ImageItem[];
  batchOptions: BatchOptions;
  onChangeBatchOptions: (next: Partial<BatchOptions>) => void;
  onFilesSelected: (files: File[]) => void;
  onProcessAll: () => Promise<void>;
  onSelectItemToEdit: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  isBatchRunning: boolean;
  batchProgress: { done: number; total: number };
  errorMessage?: string | null;
}

export function BatchWorkspace({
  items,
  batchOptions,
  onChangeBatchOptions,
  onFilesSelected,
  onProcessAll,
  onSelectItemToEdit,
  onRemoveItem,
  onClearAll,
  isBatchRunning,
  batchProgress,
  errorMessage,
}: BatchWorkspaceProps) {
  const [zipping, setZipping] = useState(false);
  const [zipPercent, setZipPercent] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);

  const readyItems = items.filter((i) => i.processed && i.status === 'done');
  const totalOriginal = items.reduce((sum, i) => sum + i.originalSize, 0);
  const totalOutput = readyItems.reduce((sum, i) => sum + (i.processed?.size || 0), 0);
  const totalMatchedOriginal = readyItems.reduce((sum, i) => sum + i.originalSize, 0);
  const totalSavedPct =
    totalMatchedOriginal > 0 ? getSavingsPercent(totalMatchedOriginal, totalOutput) : 0;

  const handleDownloadZip = async () => {
    if (readyItems.length === 0) return;
    setZipping(true);
    setZipPercent(0);
    try {
      await downloadImagesAsZip(
        readyItems.map((item) => ({
          name: item.processed!.outputName,
          blob: item.processed!.blob,
        })),
        batchOptions.zipName || 'pixelpro-batch',
        (pct) => setZipPercent(pct)
      );
    } finally {
      setZipping(false);
      setZipPercent(0);
    }
  };

  const handleExportPdf = async () => {
    if (items.length === 0) return;
    setExportingPdf(true);
    try {
      await exportImagesToPdf(items, {
        pageSize: 'a4',
        orientation: 'auto',
        margin: 'small',
        quality: Math.max(40, batchOptions.quality),
        filename: batchOptions.zipName || 'pixelpro-images',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <DropZone
        compact={items.length > 0}
        multiple
        onFilesSelected={onFilesSelected}
        errorMessage={errorMessage}
      />

      {/* Batch Configuration Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Batch Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure one rule and apply it to every image in the queue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-red-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Queue
              </button>
            )}
            <button
              type="button"
              onClick={onProcessAll}
              disabled={items.length === 0 || isBatchRunning}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              {isBatchRunning ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Processing {batchProgress.done}/{batchProgress.total}
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Process All ({items.length})
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={readyItems.length === 0 || zipping}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600"
            >
              {zipping ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Zipping {zipPercent}%
                </>
              ) : (
                <>
                  <FolderArchive className="h-3.5 w-3.5" />
                  Download ZIP ({readyItems.length})
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={items.length === 0 || exportingPdf}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50/70 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
            >
              {exportingPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Creating PDF...
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5" />
                  Image to PDF
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mode Segmented Buttons */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {([
            { id: 'keep', label: 'Compress Only' },
            { id: 'percent', label: 'Resize by %' },
            { id: 'pixels', label: 'Resize to Pixels' },
            { id: 'target-kb', label: 'Target KB / MB' },
            { id: 'convert', label: 'Convert Format' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeBatchOptions({ mode: m.id })}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                batchOptions.mode === m.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Dynamic Inputs Grid */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {batchOptions.mode === 'percent' && (
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              Scale (%)
              <input
                type="number"
                min={5}
                max={400}
                value={batchOptions.percentScale}
                onChange={(e) =>
                  onChangeBatchOptions({
                    percentScale: Math.max(5, Math.min(400, Number(e.target.value) || 100)),
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          )}

          {batchOptions.mode === 'pixels' && (
            <>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Width (px)
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={batchOptions.width}
                  onChange={(e) =>
                    onChangeBatchOptions({
                      width: Math.max(16, Math.min(8192, Number(e.target.value) || 1080)),
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Height (px)
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={batchOptions.height}
                  onChange={(e) =>
                    onChangeBatchOptions({
                      height: Math.max(16, Math.min(8192, Number(e.target.value) || 1080)),
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Fit Mode
                <select
                  value={batchOptions.fitMode}
                  onChange={(e) => onChangeBatchOptions({ fitMode: e.target.value as FitMode })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="cover">Cover (smart crop)</option>
                  <option value="contain">Contain (fit inside)</option>
                  <option value="stretch">Stretch (exact)</option>
                </select>
              </label>
            </>
          )}

          {batchOptions.mode === 'target-kb' && (
            <div className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Max File Size</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={5}
                  max={20000}
                  value={batchOptions.targetValue}
                  onChange={(e) =>
                    onChangeBatchOptions({
                      targetValue: Math.max(1, Number(e.target.value) || 100),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <select
                  value={batchOptions.targetUnit}
                  onChange={(e) =>
                    onChangeBatchOptions({ targetUnit: e.target.value as 'KB' | 'MB' })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="KB">KB</option>
                  <option value="MB">MB</option>
                </select>
              </div>
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            Output Format
            <select
              value={batchOptions.outputFormat}
              onChange={(e) =>
                onChangeBatchOptions({ outputFormat: e.target.value as OutputFormat })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="image/jpeg">JPG (JPEG)</option>
              <option value="image/png">PNG (Lossless)</option>
              <option value="image/webp">WEBP (Modern)</option>
            </select>
          </label>

          {batchOptions.mode !== 'target-kb' &&
            FORMAT_META[batchOptions.outputFormat].supportsQuality && (
              <div className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Quality</span>
                  <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                    {batchOptions.quality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={batchOptions.quality}
                  onChange={(e) => onChangeBatchOptions({ quality: Number(e.target.value) })}
                  className="studio-slider mt-2 w-full"
                />
              </div>
            )}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            Filename Prefix (optional)
            <input
              type="text"
              placeholder="e.g. web"
              value={batchOptions.filenamePrefix}
              onChange={(e) => onChangeBatchOptions({ filenamePrefix: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            ZIP Archive Name
            <input
              type="text"
              placeholder="pixelpro-batch"
              value={batchOptions.zipName}
              onChange={(e) => onChangeBatchOptions({ zipName: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
        </div>

        {/* Quick Preset shortcuts inside batch */}
        {batchOptions.mode === 'pixels' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {PIXEL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onChangeBatchOptions({ width: p.width, height: p.height })}
                className="rounded-md border border-slate-200 px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-slate-600 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
        {batchOptions.mode === 'target-kb' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {FILE_SIZE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() =>
                  onChangeBatchOptions({ targetValue: p.value, targetUnit: p.unit })
                }
                className="rounded-md border border-slate-200 px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-slate-600 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <input
            id="batch-strip-exif"
            type="checkbox"
            checked={batchOptions.stripExif}
            onChange={(e) => onChangeBatchOptions({ stripExif: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          <label
            htmlFor="batch-strip-exif"
            className="text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Strip EXIF metadata from all processed images for privacy
          </label>
        </div>

        {/* Live Progress Bar */}
        {isBatchRunning && batchProgress.total > 0 && (
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>Processing queue...</span>
              <span className="font-mono tabular-nums">
                {Math.round((batchProgress.done / batchProgress.total) * 100)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600 transition-transform duration-150 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0.03, batchProgress.done / batchProgress.total)})`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Queue Summary & Data Table */}
      {items.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
              <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                {items.length} {items.length === 1 ? 'image' : 'images'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Original total: {formatBytes(totalOriginal)}</span>
              {readyItems.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Processed: {formatBytes(totalOutput)}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      totalSavedPct > 0
                        ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }
                  >
                    {totalSavedPct > 0
                      ? `${totalSavedPct.toFixed(1)}% saved`
                      : `${Math.abs(totalSavedPct).toFixed(1)}% larger`}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-2.5">Image</th>
                  <th className="px-4 py-2.5 text-right">Original</th>
                  <th className="px-4 py-2.5 text-right">Output</th>
                  <th className="px-4 py-2.5 text-right">Savings</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const p = item.processed;
                  const saved = p ? getSavingsPercent(item.originalSize, p.size) : 0;
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={item.originalUrl}
                            alt={item.name}
                            className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover dark:border-slate-700"
                          />
                          <div className="min-w-0">
                            <p className="max-w-[210px] truncate font-semibold text-slate-900 dark:text-slate-100">
                              {item.name}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {item.originalWidth}×{item.originalHeight} · {item.originalFormat}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatBytes(item.originalSize)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {p ? (
                          <div>
                            <p className="font-semibold text-blue-600 dark:text-blue-400">
                              {formatBytes(p.size)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {p.width}×{p.height} · {FORMAT_META[p.format].label}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {p ? (
                          <span
                            className={
                              saved > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : saved < 0
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {saved > 0
                              ? `−${saved.toFixed(1)}%`
                              : saved < 0
                                ? `+${Math.abs(saved).toFixed(1)}%`
                                : '0%'}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {item.status === 'processing' && (
                          <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Processing
                          </span>
                        )}
                        {item.status === 'done' && (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            Ready
                          </span>
                        )}
                        {item.status === 'error' && (
                          <span className="font-medium text-red-600 dark:text-red-400">
                            {item.error || 'Error'}
                          </span>
                        )}
                        {item.status === 'idle' && (
                          <span className="text-slate-500 dark:text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectItemToEdit(item.id)}
                            title="Open in editor"
                            aria-label={`Edit ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={!p}
                            onClick={() => p && void shareFileSmart(p.blob, p.outputName, p.outputName)}
                            title="Share image"
                            aria-label={`Share ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-600 transition-colors hover:bg-emerald-50 disabled:opacity-35 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                          >
                            <Share2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={!p}
                            onClick={() => p && downloadBlob(p.blob, p.outputName)}
                            title="Save image"
                            aria-label={`Download ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-35 dark:text-blue-400 dark:hover:bg-blue-950/50"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            title="Remove from queue"
                            aria-label={`Remove ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
