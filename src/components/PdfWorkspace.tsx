import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { ImageItem } from '../types/image';
import { formatBytes } from '../utils/imageEngine';
import {
  exportImagesToPdf,
  type PdfExportOptions,
  type PdfMargin,
  type PdfOrientation,
  type PdfPageSize,
} from '../utils/pdfExport';
import { DropZone } from './DropZone';

interface PdfWorkspaceProps {
  items: ImageItem[];
  onFilesSelected: (files: File[]) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  loadingSample: boolean;
  errorMessage?: string | null;
}

export function PdfWorkspace({
  items,
  onFilesSelected,
  onMoveItem,
  onRemoveItem,
  onClearAll,
  onLoadSample,
  loadingSample,
  errorMessage,
}: PdfWorkspaceProps) {
  const [options, setOptions] = useState<PdfExportOptions>({
    pageSize: 'a4',
    orientation: 'auto',
    margin: 'small',
    quality: 85,
    filename: 'pixelpro-document',
  });
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [lastResult, setLastResult] = useState<{
    filename: string;
    size: number;
    pages: number;
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleExport = async () => {
    if (items.length === 0 || exporting) return;
    setExporting(true);
    setLocalError(null);
    setLastResult(null);
    setProgress({ done: 0, total: items.length });

    try {
      const result = await exportImagesToPdf(items, options, (done, total) => {
        setProgress({ done, total });
      });
      setLastResult(result);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <DropZone
        compact={items.length > 0}
        multiple
        onFilesSelected={onFilesSelected}
        onLoadSample={items.length === 0 ? onLoadSample : undefined}
        loadingSample={loadingSample}
        errorMessage={localError || errorMessage}
      />

      {items.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Page Order List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  PDF Pages ({items.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Each image becomes one page in the PDF. Use arrows to reorder pages.
                </p>
              </div>
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-red-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear all
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item, idx) => {
                const displayUrl = item.processed?.url || item.originalUrl;
                const displayW = item.processed?.width || item.originalWidth;
                const displayH = item.processed?.height || item.originalHeight;
                const displaySize = item.processed?.size || item.originalSize;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="checkerboard relative flex h-44 items-center justify-center p-3">
                      <img
                        src={displayUrl}
                        alt={item.name}
                        className="max-h-full max-w-full rounded object-contain shadow-sm"
                      />
                      <span className="absolute left-2.5 top-2.5 rounded-md bg-slate-900/80 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white dark:bg-slate-100/90 dark:text-slate-900">
                        Page {idx + 1}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </p>
                        <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                          {displayW}×{displayH} · {formatBytes(displaySize)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveItem(idx, idx - 1)}
                          title="Move page earlier"
                          aria-label={`Move ${item.name} up`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === items.length - 1}
                          onClick={() => onMoveItem(idx, idx + 1)}
                          title="Move page later"
                          aria-label={`Move ${item.name} down`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          title="Remove page"
                          aria-label={`Remove ${item.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PDF Export Settings Sidebar */}
          <aside className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 pb-3.5 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Image to PDF
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Combine one or multiple images into a single clean PDF file.
              </p>
            </div>

            {/* Page Size */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Page size
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'a4', label: 'A4' },
                  { id: 'letter', label: 'Letter' },
                  { id: 'fit', label: 'Fit Image' },
                ] as const).map((ps) => (
                  <button
                    key={ps.id}
                    type="button"
                    onClick={() => setOptions((o) => ({ ...o, pageSize: ps.id as PdfPageSize }))}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                      options.pageSize === ps.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    {ps.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation */}
            {options.pageSize !== 'fit' && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Orientation
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'auto', label: 'Auto' },
                    { id: 'portrait', label: 'Portrait' },
                    { id: 'landscape', label: 'Landscape' },
                  ] as const).map((or) => (
                    <button
                      key={or.id}
                      type="button"
                      onClick={() =>
                        setOptions((o) => ({ ...o, orientation: or.id as PdfOrientation }))
                      }
                      className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                        options.orientation === or.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {or.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Margins */}
            {options.pageSize !== 'fit' && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Page margin
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'none', label: 'None' },
                    { id: 'small', label: 'Small' },
                    { id: 'normal', label: 'Normal' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setOptions((o) => ({ ...o, margin: m.id as PdfMargin }))}
                      className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                        options.margin === m.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* PDF Image Quality */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  PDF image quality
                </span>
                <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                  {options.quality}%
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={options.quality}
                onChange={(e) => setOptions((o) => ({ ...o, quality: Number(e.target.value) }))}
                className="studio-slider w-full"
              />
            </div>

            {/* Filename */}
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              PDF filename
              <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-950">
                <input
                  type="text"
                  value={options.filename}
                  onChange={(e) => setOptions((o) => ({ ...o, filename: e.target.value }))}
                  className="w-full bg-transparent px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none dark:text-slate-100"
                />
                <span className="border-l border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  .pdf
                </span>
              </div>
            </label>

            {/* Primary Download PDF Button */}
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting || items.length === 0}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating PDF ({progress.done}/{progress.total})
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" />
                  Download PDF ({items.length} {items.length === 1 ? 'page' : 'pages'})
                </>
              )}
            </button>

            {lastResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                Saved <span className="font-mono">{lastResult.filename}</span> ·{' '}
                <span className="font-mono tabular-nums">{formatBytes(lastResult.size)}</span> ·{' '}
                {lastResult.pages} {lastResult.pages === 1 ? 'page' : 'pages'}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
