import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileDown,
  FileText,
  Gauge,
  ImagePlus,
  Layers,
  Maximize2,
  Moon,
  RefreshCw,
  Scan,
  Sun,
  X,
} from 'lucide-react';
import { BatchWorkspace } from './components/BatchWorkspace';
import { ControlPanel } from './components/ControlPanel';
import { DropZone } from './components/DropZone';
import { OnlineGate } from './components/OnlineGate';
import { PdfWorkspace } from './components/PdfWorkspace';
import { PreviewStage } from './components/PreviewStage';
import { DEFAULT_SETTINGS } from './data/presets';
import type {
  BatchOptions,
  DashboardTab,
  ImageItem,
  ImageTransforms,
  ProcessingSettings,
} from './types/image';
import {
  createImageItemFromFile,
  formatBytes,
  getTransformedDimensions,
  pickDefaultOutputFormat,
  processImage,
} from './utils/imageEngine';

const SAMPLE_IMAGE_PATH = '/src/assets/images/sample_studio_photo_1797653237685.jpg';

const NAV_TABS: {
  id: DashboardTab;
  label: string;
  shortLabel: string;
  icon: typeof Maximize2;
}[] = [
  { id: 'resizer', label: 'Image Resizer', shortLabel: 'Resizer', icon: Maximize2 },
  { id: 'compressor', label: 'Image Compressor', shortLabel: 'Compressor', icon: Gauge },
  { id: 'target-kb', label: 'Resize to KB', shortLabel: 'To KB', icon: FileDown },
  { id: 'pixels', label: 'Resize to Pixels', shortLabel: 'To Pixels', icon: Scan },
  { id: 'converter', label: 'Image Converter', shortLabel: 'Converter', icon: RefreshCw },
  { id: 'pdf', label: 'Image to PDF', shortLabel: 'To PDF', icon: FileText },
  { id: 'batch', label: 'Batch Processing', shortLabel: 'Batch', icon: Layers },
];

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pixelpro-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>('resizer');
  const [items, setItems] = useState<ImageItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<ProcessingSettings>(DEFAULT_SETTINGS);
  const [customFilename, setCustomFilename] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });

  const [batchOptions, setBatchOptions] = useState<BatchOptions>({
    mode: 'keep',
    percentScale: 75,
    width: 1280,
    height: 720,
    fitMode: 'cover',
    targetValue: 200,
    targetUnit: 'KB',
    outputFormat: 'image/webp',
    quality: 80,
    stripExif: true,
    zipName: 'pixelpro-images',
    filenamePrefix: '',
  });

  const headerInputRef = useRef<HTMLInputElement>(null);
  const runCounterRef = useRef(0);
  const itemsRef = useRef<ImageItem[]>([]);
  itemsRef.current = items;

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('pixelpro-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      for (const it of itemsRef.current) {
        URL.revokeObjectURL(it.originalUrl);
        if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
      }
    };
  }, []);

  const activeItem = items.find((i) => i.id === activeId) || items[0] || null;

  // Keep custom filename synced when active image changes
  useEffect(() => {
    if (activeItem) {
      setCustomFilename(`${activeItem.baseName}${settings.filenameSuffix}`);
    } else {
      setCustomFilename('');
    }
  }, [activeItem?.id, settings.filenameSuffix]);

  // Adjust sensible defaults when user switches dashboard tab
  const handleSelectTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    setErrorMessage(null);
    if (tab === 'target-kb') {
      setSettings((prev) => ({
        ...prev,
        targetSizeEnabled: true,
        outputFormat: prev.outputFormat === 'image/png' ? 'image/jpeg' : prev.outputFormat,
      }));
    } else if (tab === 'compressor') {
      setSettings((prev) => ({
        ...prev,
        resizeEnabled: false,
      }));
    } else if (tab === 'resizer' || tab === 'pixels') {
      setSettings((prev) => ({
        ...prev,
        resizeEnabled: true,
        targetSizeEnabled: false,
      }));
    } else if (tab === 'converter') {
      setSettings((prev) => ({
        ...prev,
        targetSizeEnabled: false,
      }));
    }
  };

  // Load files safely
  const handleFilesSelected = useCallback(async (files: File[]) => {
    setErrorMessage(null);
    const errors: string[] = [];
    const created: ImageItem[] = [];

    for (const file of files) {
      try {
        const item = await createImageItemFromFile(file);
        created.push(item);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to load "${file.name}".`);
      }
    }

    if (errors.length > 0) {
      setErrorMessage(errors.join(' '));
    }

    if (created.length > 0) {
      const first = created[0];
      setItems((prev) => {
        const isEmpty = prev.length === 0;
        if (isEmpty) {
          setSettings((s) => ({
            ...s,
            targetWidth: first.originalWidth,
            targetHeight: first.originalHeight,
            percentScale: 100,
            outputFormat: pickDefaultOutputFormat(first.mimeType),
          }));
        }
        return [...prev, ...created];
      });
      setActiveId((curr) => curr || first.id);
      if (created.length > 1 && itemsRef.current.length === 0) {
        setActiveTab('batch');
      }
    }
  }, []);

  // Load generated sample photo
  const handleLoadSample = async () => {
    setLoadingSample(true);
    setErrorMessage(null);
    try {
      const res = await fetch(SAMPLE_IMAGE_PATH);
      if (!res.ok) throw new Error('Could not load sample photo.');
      const blob = await res.blob();
      const file = new File([blob], 'coastal-pavilion.jpg', { type: 'image/jpeg' });
      await handleFilesSelected([file]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sample photo failed to load.');
    } finally {
      setLoadingSample(false);
    }
  };

  // Run single active image processor
  const runSingleProcess = useCallback(async (targetItem: ImageItem, currentSettings: ProcessingSettings) => {
    const token = ++runCounterRef.current;
    setIsProcessing(true);

    try {
      const result = await processImage(targetItem, currentSettings);
      if (token !== runCounterRef.current) {
        URL.revokeObjectURL(result.url);
        return;
      }

      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== targetItem.id) return it;
          if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
          return {
            ...it,
            processed: result,
            status: 'done',
            error: undefined,
          };
        })
      );
    } catch (err) {
      if (token !== runCounterRef.current) return;
      const msg = err instanceof Error ? err.message : 'Image processing failed.';
      setItems((prev) =>
        prev.map((it) =>
          it.id === targetItem.id ? { ...it, status: 'error', error: msg } : it
        )
      );
      setErrorMessage(msg);
    } finally {
      if (token === runCounterRef.current) {
        setIsProcessing(false);
      }
    }
  }, []);

  // Auto-process active image whenever settings or transforms change (debounced)
  const activeTransformKey = activeItem
    ? `${activeItem.transforms.rotation}-${activeItem.transforms.flipH}-${activeItem.transforms.flipV}-${
        activeItem.transforms.crop
          ? `${activeItem.transforms.crop.x.toFixed(4)}_${activeItem.transforms.crop.y.toFixed(4)}_${activeItem.transforms.crop.width.toFixed(4)}_${activeItem.transforms.crop.height.toFixed(4)}`
          : 'none'
      }`
    : '';

  const settingsKey = JSON.stringify(settings);

  useEffect(() => {
    if (!activeItem || activeTab === 'batch' || activeTab === 'pdf') return;
    const timer = window.setTimeout(() => {
      runSingleProcess(activeItem, settings);
    }, 160);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id, activeTransformKey, settingsKey, activeTab]);

  // Update transforms on active item
  const handleUpdateTransforms = (updater: (prev: ImageTransforms) => ImageTransforms) => {
    if (!activeItem) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== activeItem.id) return it;
        const nextTransforms = updater(it.transforms);
        const dims = getTransformedDimensions(
          it.originalWidth,
          it.originalHeight,
          nextTransforms
        );
        // Sync target dims if aspect ratio locked or crop changed
        if (nextTransforms.crop !== it.transforms.crop || nextTransforms.rotation !== it.transforms.rotation) {
          setSettings((s) => ({
            ...s,
            targetWidth: dims.width,
            targetHeight: dims.height,
          }));
        }
        return { ...it, transforms: nextTransforms };
      })
    );
  };

  // Reset active image transforms & settings
  const handleResetAll = () => {
    if (!activeItem) return;
    setErrorMessage(null);
    setItems((prev) =>
      prev.map((it) =>
        it.id === activeItem.id
          ? { ...it, transforms: { rotation: 0, flipH: false, flipV: false, crop: null } }
          : it
      )
    );
    setSettings({
      ...DEFAULT_SETTINGS,
      targetWidth: activeItem.originalWidth,
      targetHeight: activeItem.originalHeight,
      outputFormat: pickDefaultOutputFormat(activeItem.mimeType),
      targetSizeEnabled: activeTab === 'target-kb',
    });
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.processed?.url) URL.revokeObjectURL(target.processed.url);
      }
      const next = prev.filter((i) => i.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleMoveItem = (fromIndex: number, toIndex: number) => {
    setItems((prev) => {
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleClearAll = () => {
    for (const it of items) {
      URL.revokeObjectURL(it.originalUrl);
      if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
    }
    setItems([]);
    setActiveId(null);
    setErrorMessage(null);
  };

  // Batch processing handler
  const handleProcessAll = async () => {
    if (items.length === 0 || isBatchRunning) return;
    setIsBatchRunning(true);
    setErrorMessage(null);
    setBatchProgress({ done: 0, total: items.length });

    const batchSettings: ProcessingSettings = {
      ...DEFAULT_SETTINGS,
      resizeEnabled: batchOptions.mode === 'percent' || batchOptions.mode === 'pixels',
      resizeUnit: batchOptions.mode === 'percent' ? 'percent' : 'px',
      percentScale: batchOptions.percentScale,
      targetWidth: batchOptions.width,
      targetHeight: batchOptions.height,
      fitMode: batchOptions.fitMode,
      lockAspectRatio: batchOptions.mode === 'percent',
      targetSizeEnabled: batchOptions.mode === 'target-kb',
      targetSizeValue: batchOptions.targetValue,
      targetSizeUnit: batchOptions.targetUnit,
      allowDownscaleForTarget: true,
      outputFormat: batchOptions.outputFormat,
      quality: batchOptions.quality,
      stripExif: batchOptions.stripExif,
      filenameSuffix: settings.filenameSuffix,
    };

    const queue = [...items];
    let done = 0;

    for (const item of queue) {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: 'processing', error: undefined } : it))
      );
      try {
        const result = await processImage(item, batchSettings, batchOptions.filenamePrefix);
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== item.id) return it;
            if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
            return { ...it, processed: result, status: 'done', error: undefined };
          })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to process';
        setItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, status: 'error', error: msg } : it))
        );
      }
      done += 1;
      setBatchProgress({ done, total: queue.length });
    }

    setIsBatchRunning(false);
  };

  return (
    <OnlineGate>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors duration-150 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
            <Maximize2 className="h-4 w-4" strokeWidth={2.4} />
          </div>
          <span className="text-lg font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-white">
            PixelPro
          </span>
        </div>

        <div className="hidden md:flex items-center text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>Client-side image studio</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>100% private</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={headerInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp,.bmp,.gif"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) handleFilesSelected(files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Light mode' : 'Dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => headerInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload Images</span>
            <span className="sm:hidden">Upload</span>
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Desktop Left Sidebar */}
        <nav
          aria-label="Image tools"
          className="hidden w-60 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-3 lg:flex dark:border-slate-800 dark:bg-slate-900"
        >
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTab(t.id)}
                className={`flex items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                  {t.label}
                </span>
                {t.id === 'batch' && items.length > 0 && (
                  <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                    {items.length}
                  </span>
                )}
              </button>
            );
          })}

          {items.length > 0 && (
            <div className="mt-auto border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {items.length} {items.length === 1 ? 'file loaded' : 'files loaded'}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums">
                  {formatBytes(items.reduce((s, i) => s + i.originalSize, 0))} total
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearAll}
                className="mt-1 w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                Clear workspace
              </button>
            </div>
          )}
        </nav>

        {/* Mobile / Tablet Horizontal Tab Bar */}
        <nav
          aria-label="Image tools mobile"
          className="thin-scroll flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden dark:border-slate-800 dark:bg-slate-900"
        >
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.shortLabel}
                {t.id === 'batch' && items.length > 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-70">
                    {items.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Workspace Content */}
        <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-5 p-4 sm:p-6">
          {errorMessage && items.length > 0 && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-1 hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'batch' ? (
            <BatchWorkspace
              items={items}
              batchOptions={batchOptions}
              onChangeBatchOptions={(next) =>
                setBatchOptions((prev) => ({ ...prev, ...next }))
              }
              onFilesSelected={handleFilesSelected}
              onProcessAll={handleProcessAll}
              onSelectItemToEdit={(id) => {
                setActiveId(id);
                setActiveTab('resizer');
              }}
              onRemoveItem={handleRemoveItem}
              onClearAll={handleClearAll}
              isBatchRunning={isBatchRunning}
              batchProgress={batchProgress}
              errorMessage={errorMessage}
            />
          ) : activeTab === 'pdf' ? (
            <PdfWorkspace
              items={items}
              onFilesSelected={handleFilesSelected}
              onMoveItem={handleMoveItem}
              onRemoveItem={handleRemoveItem}
              onClearAll={handleClearAll}
              onLoadSample={handleLoadSample}
              loadingSample={loadingSample}
              errorMessage={errorMessage}
            />
          ) : !activeItem ? (
            <DropZone
              onFilesSelected={handleFilesSelected}
              onLoadSample={handleLoadSample}
              loadingSample={loadingSample}
              multiple
              errorMessage={errorMessage}
            />
          ) : (
            <>
              {/* Active Image Strip (when user has 1+ files, easy switching & quick add) */}
              {items.length > 1 && (
                <div className="thin-scroll flex items-center gap-2 overflow-x-auto pb-1">
                  {items.map((it) => {
                    const selected = it.id === activeItem.id;
                    return (
                      <div
                        key={it.id}
                        className={`group relative flex shrink-0 items-center gap-2.5 rounded-xl border p-1.5 pr-3 transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveId(it.id)}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <img
                            src={it.originalUrl}
                            alt={it.name}
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                          <div className="max-w-[130px]">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {it.name}
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                              {formatBytes(it.originalSize)}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(it.id)}
                          aria-label={`Remove ${it.name}`}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setActiveTab('batch')}
                    className="shrink-0 whitespace-nowrap rounded-xl border border-dashed border-slate-300 px-3.5 py-3 text-xs font-semibold text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-blue-500 dark:hover:text-blue-400"
                  >
                    Manage batch ({items.length})
                  </button>
                </div>
              )}

              {/* Primary 2-Column Studio Grid */}
              <div className="grid flex-1 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
                <PreviewStage
                  item={activeItem}
                  isProcessing={isProcessing}
                  onUpdateTransforms={handleUpdateTransforms}
                  onResetAll={handleResetAll}
                />

                <ControlPanel
                  tab={activeTab}
                  item={activeItem}
                  settings={settings}
                  onUpdateSettings={(partial) =>
                    setSettings((prev) => ({ ...prev, ...partial }))
                  }
                  isProcessing={isProcessing}
                  onReprocess={() => runSingleProcess(activeItem, settings)}
                  customFilename={customFilename}
                  onChangeCustomFilename={setCustomFilename}
                />
              </div>
            </>
          )}
        </main>
      </div>
    </div>
    </OnlineGate>
  );
}
