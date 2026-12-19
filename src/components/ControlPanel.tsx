import { useState } from 'react';
import { Download, FileText, Loader2, Lock, Share2, Unlock } from 'lucide-react';
import {
  COMPRESSION_PRESETS,
  FILE_SIZE_PRESETS,
  FORMAT_META,
  PIXEL_PRESETS,
  PLATFORM_PRESETS,
} from '../data/presets';
import type {
  CompressionPreset,
  DashboardTab,
  FitMode,
  ImageItem,
  OutputFormat,
  ProcessingSettings,
} from '../types/image';
import {
  downloadBlob,
  formatBytes,
  getSavingsPercent,
  getTransformedDimensions,
} from '../utils/imageEngine';
import { shareFileSmart } from '../utils/nativeFiles';
import { exportImagesToPdf } from '../utils/pdfExport';

interface ControlPanelProps {
  tab: Exclude<DashboardTab, 'batch' | 'pdf'>;
  item: ImageItem;
  settings: ProcessingSettings;
  onUpdateSettings: (partial: Partial<ProcessingSettings>) => void;
  isProcessing: boolean;
  onReprocess: () => void;
  customFilename: string;
  onChangeCustomFilename: (name: string) => void;
}

export function ControlPanel({
  tab,
  item,
  settings,
  onUpdateSettings,
  isProcessing,
  onReprocess,
  customFilename,
  onChangeCustomFilename,
}: ControlPanelProps) {
  const baseDims = getTransformedDimensions(
    item.originalWidth,
    item.originalHeight,
    item.transforms
  );
  const aspectRatio = baseDims.width / baseDims.height;

  const handleWidthChange = (raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) return;
    const nextW = Math.round(val);
    if (settings.lockAspectRatio && nextW > 0) {
      const nextH = Math.max(1, Math.round(nextW / aspectRatio));
      onUpdateSettings({ resizeEnabled: true, targetWidth: nextW, targetHeight: nextH });
    } else {
      onUpdateSettings({ resizeEnabled: true, targetWidth: nextW });
    }
  };

  const handleHeightChange = (raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) return;
    const nextH = Math.round(val);
    if (settings.lockAspectRatio && nextH > 0) {
      const nextW = Math.max(1, Math.round(nextH * aspectRatio));
      onUpdateSettings({ resizeEnabled: true, targetWidth: nextW, targetHeight: nextH });
    } else {
      onUpdateSettings({ resizeEnabled: true, targetHeight: nextH });
    }
  };

  const applyPixelPreset = (width: number, height: number, keepRatioIfNeeded = false) => {
    if (keepRatioIfNeeded) {
      onUpdateSettings({
        resizeEnabled: true,
        resizeUnit: 'px',
        targetWidth: width,
        targetHeight: height,
        lockAspectRatio: false,
      });
    } else {
      onUpdateSettings({
        resizeEnabled: true,
        resizeUnit: 'px',
        targetWidth: width,
        targetHeight: height,
        lockAspectRatio: false,
      });
    }
  };

  const handleCompressionPreset = (preset: Exclude<CompressionPreset, 'custom'>) => {
    onUpdateSettings({
      compressionPreset: preset,
      quality: COMPRESSION_PRESETS[preset].quality,
      targetSizeEnabled: false,
    });
  };

  const handleQualityChange = (q: number) => {
    onUpdateSettings({
      quality: q,
      compressionPreset: 'custom',
      targetSizeEnabled: false,
    });
  };

  const [exportingPdf, setExportingPdf] = useState(false);
  const [sharing, setSharing] = useState(false);

  const handleDownload = () => {
    if (!item.processed) return;
    const ext = FORMAT_META[item.processed.format].ext;
    const clean = customFilename.trim().replace(/\.[a-z0-9]+$/i, '') || `${item.baseName}${settings.filenameSuffix}`;
    downloadBlob(item.processed.blob, `${clean}.${ext}`);
  };

  const handleShareImage = async () => {
    if (!item.processed || sharing) return;
    setSharing(true);
    try {
      const ext = FORMAT_META[item.processed.format].ext;
      const clean = customFilename.trim().replace(/\.[a-z0-9]+$/i, '') || `${item.baseName}${settings.filenameSuffix}`;
      await shareFileSmart(item.processed.blob, `${clean}.${ext}`, `${clean}.${ext}`);
    } finally {
      setSharing(false);
    }
  };

  const handleExportSinglePdf = async () => {
    setExportingPdf(true);
    try {
      const clean =
        customFilename.trim().replace(/\.[a-z0-9]+$/i, '') ||
        `${item.baseName}${settings.filenameSuffix}`;
      await exportImagesToPdf([item], {
        pageSize: 'a4',
        orientation: 'auto',
        margin: 'small',
        quality: Math.max(40, settings.quality),
        filename: clean,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const processed = item.processed;
  const savings = processed ? getSavingsPercent(item.originalSize, processed.size) : 0;
  const formatMeta = FORMAT_META[settings.outputFormat];
  const ext = formatMeta.ext;

  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Section Header */}
      <div className="border-b border-slate-100 pb-3.5 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          {tab === 'resizer' && 'Image Resizer'}
          {tab === 'compressor' && 'Image Compressor'}
          {tab === 'target-kb' && 'Resize to Target KB'}
          {tab === 'pixels' && 'Resize to Pixels'}
          {tab === 'converter' && 'Image Converter'}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {tab === 'resizer' && 'Set exact pixels or scale smoothly by percentage.'}
          {tab === 'compressor' && 'Balance file size and sharpness with live preview.'}
          {tab === 'target-kb' && 'Automatically optimizes quality & size to hit your limit.'}
          {tab === 'pixels' && 'One-click standard, HD, and social dimensions.'}
          {tab === 'converter' && 'Switch between JPG, PNG, and WEBP effortlessly.'}
        </p>
      </div>

      {/* TAB: RESIZER */}
      {tab === 'resizer' && (
        <div className="flex flex-col gap-4">
          {/* Unit switcher */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Dimension unit
            </span>
            <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['px', 'percent'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => onUpdateSettings({ resizeEnabled: true, resizeUnit: unit })}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    settings.resizeUnit === unit
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {unit === 'px' ? 'Pixels (PX)' : 'Percent (%)'}
                </button>
              ))}
            </div>
          </div>

          {settings.resizeUnit === 'px' ? (
            <>
              <div className="flex items-end gap-2">
                <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Width (px)
                  <input
                    type="number"
                    min={1}
                    max={8192}
                    value={settings.resizeEnabled ? settings.targetWidth : baseDims.width}
                    onChange={(e) => handleWidthChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ lockAspectRatio: !settings.lockAspectRatio })
                  }
                  title={
                    settings.lockAspectRatio
                      ? 'Unlock aspect ratio'
                      : 'Lock aspect ratio'
                  }
                  aria-label="Toggle aspect ratio lock"
                  className={`mb-0.5 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border transition-colors ${
                    settings.lockAspectRatio
                      ? 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-400'
                      : 'border-slate-300 bg-white text-slate-400 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-500'
                  }`}
                >
                  {settings.lockAspectRatio ? (
                    <Lock className="h-4 w-4" />
                  ) : (
                    <Unlock className="h-4 w-4" />
                  )}
                </button>

                <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Height (px)
                  <input
                    type="number"
                    min={1}
                    max={8192}
                    value={settings.resizeEnabled ? settings.targetHeight : baseDims.height}
                    onChange={(e) => handleHeightChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>

              {!settings.lockAspectRatio && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Fit mode
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'cover', label: 'Cover' },
                      { id: 'contain', label: 'Contain' },
                      { id: 'stretch', label: 'Stretch' },
                    ] as const).map((fm) => (
                      <button
                        key={fm.id}
                        type="button"
                        onClick={() => onUpdateSettings({ fitMode: fm.id as FitMode })}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                          settings.fitMode === fm.id
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {fm.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">Scale</span>
                <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                  {settings.percentScale}% ({Math.round((baseDims.width * settings.percentScale) / 100)}×
                  {Math.round((baseDims.height * settings.percentScale) / 100)})
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={200}
                step={1}
                value={settings.percentScale}
                onChange={(e) =>
                  onUpdateSettings({ resizeEnabled: true, percentScale: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
              <div className="flex gap-1.5 pt-1">
                {[25, 50, 75, 100, 150].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onUpdateSettings({ resizeEnabled: true, percentScale: pct })}
                    className={`flex-1 rounded-md border py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                      settings.percentScale === pct
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Platform presets */}
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Platform presets
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {PLATFORM_PRESETS.map((p) => {
                const active =
                  settings.resizeEnabled &&
                  settings.resizeUnit === 'px' &&
                  settings.targetWidth === p.width &&
                  settings.targetHeight === p.height;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPixelPreset(p.width, p.height)}
                    className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/80 dark:border-blue-500 dark:bg-blue-950/50'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {p.label}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                      {p.width}×{p.height}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB: PIXELS */}
      {tab === 'pixels' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            {PIXEL_PRESETS.map((p) => {
              const active =
                settings.resizeEnabled &&
                settings.resizeUnit === 'px' &&
                settings.targetWidth === p.width &&
                settings.targetHeight === p.height;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPixelPreset(p.width, p.height)}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/80 dark:border-blue-500 dark:bg-blue-950/50'
                      : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-blue-700 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {p.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {p.hint}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-end gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              Custom Width
              <input
                type="number"
                min={1}
                max={8192}
                value={settings.resizeEnabled ? settings.targetWidth : baseDims.width}
                onChange={(e) => handleWidthChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <button
              type="button"
              onClick={() => onUpdateSettings({ lockAspectRatio: !settings.lockAspectRatio })}
              aria-label="Toggle aspect ratio lock"
              className={`mb-0.5 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border transition-colors ${
                settings.lockAspectRatio
                  ? 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-400'
                  : 'border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-950'
              }`}
            >
              {settings.lockAspectRatio ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            </button>
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              Custom Height
              <input
                type="number"
                min={1}
                max={8192}
                value={settings.resizeEnabled ? settings.targetHeight : baseDims.height}
                onChange={(e) => handleHeightChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Fit mode</span>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'cover', label: 'Cover' },
                { id: 'contain', label: 'Contain' },
                { id: 'stretch', label: 'Stretch' },
              ] as const).map((fm) => (
                <button
                  key={fm.id}
                  type="button"
                  onClick={() => onUpdateSettings({ fitMode: fm.id })}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    settings.fitMode === fm.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {fm.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: COMPRESSOR */}
      {tab === 'compressor' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Compression level
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'custom'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => {
                    if (level === 'custom') {
                      onUpdateSettings({ compressionPreset: 'custom', targetSizeEnabled: false });
                    } else {
                      handleCompressionPreset(level);
                    }
                  }}
                  className={`rounded-lg border py-2 text-xs font-semibold capitalize transition-colors ${
                    settings.compressionPreset === level && !settings.targetSizeEnabled
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
            {settings.compressionPreset !== 'custom' && !settings.targetSizeEnabled && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {COMPRESSION_PRESETS[settings.compressionPreset].description}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Quality</span>
              <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                {settings.quality}%
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              disabled={!formatMeta.supportsQuality}
              value={settings.quality}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              className="studio-slider w-full disabled:opacity-40"
            />
            {!formatMeta.supportsQuality && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                PNG is lossless. Switch to JPG or WEBP to adjust quality compression.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={settings.targetSizeEnabled}
                onChange={(e) => onUpdateSettings({ targetSizeEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-blue-600"
              />
              Compress to exact target file size
            </label>

            {settings.targetSizeEnabled && (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={settings.targetSizeValue}
                    onChange={(e) =>
                      onUpdateSettings({
                        targetSizeValue: Math.max(1, Number(e.target.value) || 100),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <select
                    value={settings.targetSizeUnit}
                    onChange={(e) =>
                      onUpdateSettings({ targetSizeUnit: e.target.value as 'KB' | 'MB' })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="KB">KB</option>
                    <option value="MB">MB</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={settings.allowDownscaleForTarget}
                    onChange={(e) =>
                      onUpdateSettings({ allowDownscaleForTarget: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded accent-blue-600"
                  />
                  Auto-optimize dimensions if needed to reach target
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: TARGET KB */}
      {tab === 'target-kb' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            {FILE_SIZE_PRESETS.map((preset) => {
              const active =
                settings.targetSizeEnabled &&
                settings.targetSizeValue === preset.value &&
                settings.targetSizeUnit === preset.unit;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      targetSizeEnabled: true,
                      targetSizeValue: preset.value,
                      targetSizeUnit: preset.unit,
                      // If user is on lossless PNG, keep it or encourage best match
                    })
                  }
                  className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-violet-600 bg-violet-50/80 dark:border-violet-500 dark:bg-violet-950/50'
                      : 'border-slate-200 hover:border-violet-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-violet-700 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {preset.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {preset.useCase}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Custom target size
            </span>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={50000}
                value={settings.targetSizeValue}
                onChange={(e) =>
                  onUpdateSettings({
                    targetSizeEnabled: true,
                    targetSizeValue: Math.max(1, Number(e.target.value) || 50),
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <select
                value={settings.targetSizeUnit}
                onChange={(e) =>
                  onUpdateSettings({
                    targetSizeEnabled: true,
                    targetSizeUnit: e.target.value as 'KB' | 'MB',
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="KB">KB</option>
                <option value="MB">MB</option>
              </select>
            </div>
            <label className="mt-1 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={settings.allowDownscaleForTarget}
                onChange={(e) =>
                  onUpdateSettings({ allowDownscaleForTarget: e.target.checked })
                }
                className="h-4 w-4 rounded accent-violet-600"
              />
              Automatically scale dimensions if needed
            </label>
          </div>
        </div>
      )}

      {/* TAB: CONVERTER */}
      {tab === 'converter' && (
        <div className="flex flex-col gap-3">
          {(['image/jpeg', 'image/png', 'image/webp'] as OutputFormat[]).map((fmt) => {
            const meta = FORMAT_META[fmt];
            const active = settings.outputFormat === fmt;
            return (
              <button
                key={fmt}
                type="button"
                onClick={() => onUpdateSettings({ outputFormat: fmt })}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/50'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Convert to {meta.label}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    .{meta.ext}
                  </span>
                </div>
                <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {meta.hint}
                </span>
              </button>
            );
          })}

          {settings.outputFormat === 'image/jpeg' && item.hasTransparency && (
            <label className="mt-1 flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300">
              <span>Transparent background fill</span>
              <input
                type="color"
                value={settings.backgroundColor}
                onChange={(e) => onUpdateSettings({ backgroundColor: e.target.value })}
                className="h-6 w-10 rounded border-0 bg-transparent p-0"
              />
            </label>
          )}
        </div>
      )}

      {/* Shared Output Format & Quality (shown cleanly where not duplicated) */}
      <div className="flex flex-col gap-3.5 border-t border-slate-100 pt-4 dark:border-slate-800">
        {tab !== 'converter' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Output format
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['image/jpeg', 'image/png', 'image/webp'] as OutputFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onUpdateSettings({ outputFormat: fmt })}
                  className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                    settings.outputFormat === fmt
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {FORMAT_META[fmt].label}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab !== 'compressor' && tab !== 'target-kb' && formatMeta.supportsQuality && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Quality</span>
              <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                {settings.quality}%
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              value={settings.quality}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>
        )}

        {tab !== 'converter' && settings.outputFormat === 'image/jpeg' && item.hasTransparency && (
          <label className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>Transparency fill color</span>
            <input
              type="color"
              value={settings.backgroundColor}
              onChange={(e) => onUpdateSettings({ backgroundColor: e.target.value })}
              className="h-6 w-10 rounded border-0 bg-transparent p-0"
            />
          </label>
        )}

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={settings.stripExif}
            onChange={(e) => onUpdateSettings({ stripExif: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          Remove EXIF metadata (location, camera info)
        </label>

        {/* Output Filename */}
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
          Output filename
          <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-950">
            <input
              type="text"
              value={customFilename}
              onChange={(e) => onChangeCustomFilename(e.target.value)}
              className="w-full bg-transparent px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none dark:text-slate-100"
            />
            <span className="border-l border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              .{ext}
            </span>
          </div>
        </label>
      </div>

      {/* Download Action */}
      <div className="mt-auto flex flex-col gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!processed || isProcessing}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
        >
          {isProcessing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Download {formatMeta.label}
              {processed ? ` (${formatBytes(processed.size)})` : ''}
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleShareImage}
            disabled={!processed || isProcessing || sharing}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-[0_3px_0_#047857,inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#047857] disabled:opacity-50 dark:border-emerald-800"
          >
            {sharing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            Share
          </button>

          <button
            type="button"
            onClick={handleExportSinglePdf}
            disabled={exportingPdf || isProcessing}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-gradient-to-b from-rose-500 to-rose-600 px-3 py-2 text-xs font-bold text-white shadow-[0_3px_0_#be123c,inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#be123c] disabled:opacity-50 dark:border-rose-800"
          >
            {exportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            To PDF
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>
            {processed
              ? savings > 0
                ? `${savings.toFixed(1)}% smaller`
                : savings < 0
                  ? `${Math.abs(savings).toFixed(1)}% larger`
                  : 'Same size'
              : 'Live preview'}
          </span>
          <button
            type="button"
            onClick={onReprocess}
            disabled={isProcessing}
            className="font-sans font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Re-apply
          </button>
        </div>
      </div>
    </aside>
  );
}
