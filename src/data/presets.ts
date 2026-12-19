import type {
  CompressionPreset,
  OutputFormat,
  PixelPreset,
  ProcessingSettings,
  SizePreset,
} from '../types/image';

export const FILE_SIZE_PRESETS: SizePreset[] = [
  { label: '20 KB', value: 20, unit: 'KB', bytes: 20 * 1024, useCase: 'Signatures & forms' },
  { label: '50 KB', value: 50, unit: 'KB', bytes: 50 * 1024, useCase: 'Exam & ID portals' },
  { label: '100 KB', value: 100, unit: 'KB', bytes: 100 * 1024, useCase: 'Passport & profile' },
  { label: '200 KB', value: 200, unit: 'KB', bytes: 200 * 1024, useCase: 'Web thumbnails' },
  { label: '500 KB', value: 500, unit: 'KB', bytes: 500 * 1024, useCase: 'Blog & CMS media' },
  { label: '1 MB', value: 1, unit: 'MB', bytes: 1024 * 1024, useCase: 'Email attachments' },
  { label: '2 MB', value: 2, unit: 'MB', bytes: 2 * 1024 * 1024, useCase: 'High-res web hero' },
  { label: '5 MB', value: 5, unit: 'MB', bytes: 5 * 1024 * 1024, useCase: 'Print & archive' },
];

export const PIXEL_PRESETS: PixelPreset[] = [
  { label: '100×100', width: 100, height: 100, category: 'Standard', hint: 'Tiny avatar' },
  { label: '200×200', width: 200, height: 200, category: 'Standard', hint: 'Profile icon' },
  { label: '300×300', width: 300, height: 300, category: 'Standard', hint: 'Thumbnail' },
  { label: '500×500', width: 500, height: 500, category: 'Standard', hint: 'Product square' },
  { label: '1080×1080', width: 1080, height: 1080, category: 'Social', hint: 'Instagram square' },
  { label: '1920×1080', width: 1920, height: 1080, category: 'Web', hint: 'Full HD 16:9' },
  { label: '1280×720', width: 1280, height: 720, category: 'Web', hint: 'YouTube HD' },
];

export const PLATFORM_PRESETS: PixelPreset[] = [
  { label: 'Instagram Square', width: 1080, height: 1080, category: 'Social', hint: '1:1 feed post' },
  { label: 'Instagram Portrait', width: 1080, height: 1350, category: 'Social', hint: '4:5 feed post' },
  { label: 'Story / Reel', width: 1080, height: 1920, category: 'Social', hint: '9:16 vertical' },
  { label: 'YouTube Thumbnail', width: 1280, height: 720, category: 'Social', hint: '16:9 cover' },
  { label: 'LinkedIn Banner', width: 1584, height: 396, category: 'Social', hint: '4:1 profile' },
  { label: 'X / Twitter Header', width: 1500, height: 500, category: 'Social', hint: '3:1 banner' },
  { label: 'Full HD Desktop', width: 1920, height: 1080, category: 'Web', hint: '16:9 wallpaper' },
  { label: 'Open Graph Share', width: 1200, height: 630, category: 'Web', hint: 'Link preview' },
];

export const COMPRESSION_PRESETS: Record<
  Exclude<CompressionPreset, 'custom'>,
  { label: string; quality: number; description: string }
> = {
  low: {
    label: 'Low',
    quality: 90,
    description: 'Near-lossless sharpness, modest size reduction',
  },
  medium: {
    label: 'Medium',
    quality: 78,
    description: 'Balanced visual fidelity and fast web loading',
  },
  high: {
    label: 'High',
    quality: 52,
    description: 'Strongest size savings for emails & portals',
  },
};

export const FORMAT_META: Record<
  OutputFormat,
  { label: string; ext: string; supportsQuality: boolean; supportsTransparency: boolean; hint: string }
> = {
  'image/jpeg': {
    label: 'JPG',
    ext: 'jpg',
    supportsQuality: true,
    supportsTransparency: false,
    hint: 'Best compatibility for photos and exact KB targets',
  },
  'image/png': {
    label: 'PNG',
    ext: 'png',
    supportsQuality: false,
    supportsTransparency: true,
    hint: 'Lossless crisp graphics with transparency support',
  },
  'image/webp': {
    label: 'WEBP',
    ext: 'webp',
    supportsQuality: true,
    supportsTransparency: true,
    hint: 'Smallest modern web size with transparency',
  },
};

export const CROP_RATIOS: { label: string; value: number | null }[] = [
  { label: 'Free', value: null },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '16:9', value: 16 / 9 },
  { label: '3:2', value: 3 / 2 },
  { label: '9:16', value: 9 / 16 },
];

export const ACCEPTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'];

export const DEFAULT_SETTINGS: ProcessingSettings = {
  resizeEnabled: false,
  resizeUnit: 'px',
  targetWidth: 1920,
  targetHeight: 1080,
  percentScale: 100,
  lockAspectRatio: true,
  fitMode: 'cover',

  outputFormat: 'image/jpeg',
  backgroundColor: '#ffffff',
  compressionPreset: 'medium',
  quality: 80,

  targetSizeEnabled: false,
  targetSizeValue: 100,
  targetSizeUnit: 'KB',
  allowDownscaleForTarget: true,

  stripExif: true,
  filenameSuffix: '-pixelpro',
};
