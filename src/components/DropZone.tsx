import { useRef, useState } from 'react';
import { ImagePlus, ShieldCheck, Upload } from 'lucide-react';

interface DropZoneProps {
  onFilesSelected: (files: File[]) => void;
  onLoadSample?: () => void;
  loadingSample?: boolean;
  compact?: boolean;
  multiple?: boolean;
  errorMessage?: string | null;
}

export function DropZone({
  onFilesSelected,
  onLoadSample,
  loadingSample = false,
  compact = false,
  multiple = true,
  errorMessage,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
    e.target.value = '';
  };

  if (compact) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex items-center justify-between gap-4 rounded-xl border border-dashed px-5 py-4 transition-colors duration-150 ${
          dragging
            ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/70 dark:hover:bg-slate-800/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp,.bmp,.gif"
          multiple={multiple}
          onChange={handleInputChange}
          className="hidden"
        />
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <ImagePlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              Drop more images here or browse
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              JPG · PNG · WEBP · BMP · GIF
            </p>
          </div>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600">
          Add Images
        </span>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center justify-center py-6 sm:py-10">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex w-full max-w-2xl flex-col items-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all duration-150 sm:px-10 sm:py-16 ${
          dragging
            ? 'scale-[1.01] border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white dark:border-slate-700/90 dark:bg-slate-900'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp,.bmp,.gif"
          multiple={multiple}
          onChange={handleInputChange}
          className="hidden"
        />

        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
          <Upload className="h-7 w-7" strokeWidth={2} />
        </div>

        <h1 className="max-w-lg text-2xl font-bold tracking-tight text-slate-900 text-balance sm:text-3xl dark:text-slate-50">
          Resize, compress, and convert images privately
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
          Drop one or multiple photos to resize by pixels or target KB, crop, rotate, strip EXIF, or export as ZIP.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            <ImagePlus className="h-4 w-4" />
            Select Images
          </button>

          {onLoadSample && (
            <button
              type="button"
              onClick={onLoadSample}
              disabled={loadingSample}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {loadingSample ? 'Loading sample...' : 'Try sample photo'}
            </button>
          )}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>JPG</span>
          <span aria-hidden="true">·</span>
          <span>JPEG</span>
          <span aria-hidden="true">·</span>
          <span>PNG</span>
          <span aria-hidden="true">·</span>
          <span>WEBP</span>
          <span aria-hidden="true">·</span>
          <span>BMP</span>
          <span aria-hidden="true">·</span>
          <span>GIF</span>
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>Processed directly in your browser — images never leave your device</span>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 w-full rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-left text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
