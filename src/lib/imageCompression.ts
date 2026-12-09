import imageCompression, { type Options } from 'browser-image-compression';

export type ImageCompressionProfile =
  | 'og'
  | 'hero'
  | 'cover'
  | 'logo'
  | 'favicon'
  | 'content';

export interface CompressedUploadResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  wasCompressed: boolean;
  skippedReason?: string;
}

const MAX_OG_BYTES = 200 * 1024; // 200 KB strict cap for OpenGraph & Hero/Cover social previews

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function renameWithMimeExtension(originalName: string, mimeType: string): string {
  const ext = MIME_TO_EXT[mimeType.toLowerCase()];
  if (!ext) return originalName;
  const dotIdx = originalName.lastIndexOf('.');
  const base = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
  return `${base}${ext}`;
}

function isBypassedMedia(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const lowerName = (file.name || '').toLowerCase();

  if (!mime.startsWith('image/')) {
    return 'non-image';
  }
  if (
    mime === 'image/svg+xml' ||
    mime === 'image/gif' ||
    mime === 'image/x-icon' ||
    mime === 'image/vnd.microsoft.icon' ||
    lowerName.endsWith('.svg') ||
    lowerName.endsWith('.gif') ||
    lowerName.endsWith('.ico')
  ) {
    return 'vector-icon-or-animated';
  }
  return null;
}

async function runPass(file: File, options: Options): Promise<File> {
  const compressed = await imageCompression(file, {
    ...options,
    useWebWorker: false,
  });
  const finalMime = compressed.type || options.fileType || file.type;
  const finalName = renameWithMimeExtension(file.name || 'image', finalMime);
  return new File([compressed], finalName, {
    type: finalMime,
    lastModified: file.lastModified || Date.now(),
  });
}

export function formatCompressionBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function compressImageForUpload(
  file: File,
  profile: ImageCompressionProfile = 'content'
): Promise<CompressedUploadResult> {
  const originalBytes = file.size;
  const bypassReason = isBypassedMedia(file);
  if (bypassReason) {
    return {
      file,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
      skippedReason: bypassReason,
    };
  }

  try {
    const mime = (file.type || '').toLowerCase();
    let resultFile: File = file;

    if (profile === 'og') {
      resultFile = await runPass(file, {
        maxSizeMB: 0.185,
        maxWidthOrHeight: 1200,
        initialQuality: 0.85,
        maxIteration: 12,
        fileType: 'image/jpeg',
      });
      if (resultFile.size > MAX_OG_BYTES) {
        resultFile = await runPass(resultFile, {
          maxSizeMB: 0.165,
          maxWidthOrHeight: 1000,
          initialQuality: 0.68,
          maxIteration: 14,
          fileType: 'image/jpeg',
        });
      }
      if (resultFile.size > MAX_OG_BYTES) {
        resultFile = await runPass(resultFile, {
          maxSizeMB: 0.15,
          maxWidthOrHeight: 800,
          initialQuality: 0.55,
          maxIteration: 15,
          fileType: 'image/jpeg',
        });
      }
    } else if (profile === 'hero' || profile === 'cover') {
      const preferredMime = mime === 'image/png' ? 'image/webp' : mime || 'image/jpeg';
      resultFile = await runPass(file, {
        maxSizeMB: 0.19,
        maxWidthOrHeight: 1600,
        initialQuality: 0.85,
        maxIteration: 12,
        fileType: preferredMime,
      });
      if (resultFile.size > MAX_OG_BYTES) {
        resultFile = await runPass(resultFile, {
          maxSizeMB: 0.175,
          maxWidthOrHeight: 1280,
          initialQuality: 0.72,
          maxIteration: 14,
          fileType: 'image/jpeg',
        });
      }
      if (resultFile.size > MAX_OG_BYTES) {
        resultFile = await runPass(resultFile, {
          maxSizeMB: 0.155,
          maxWidthOrHeight: 960,
          initialQuality: 0.58,
          maxIteration: 15,
          fileType: 'image/jpeg',
        });
      }
    } else if (profile === 'favicon') {
      resultFile = await runPass(file, {
        maxSizeMB: 0.09,
        maxWidthOrHeight: 512,
        initialQuality: 0.88,
        maxIteration: 12,
        fileType: mime === 'image/jpeg' ? 'image/jpeg' : 'image/png',
      });
      if (resultFile.size > 150 * 1024) {
        resultFile = await runPass(resultFile, {
          maxSizeMB: 0.08,
          maxWidthOrHeight: 256,
          initialQuality: 0.82,
          maxIteration: 12,
          fileType: 'image/webp',
        });
      }
    } else if (profile === 'logo') {
      resultFile = await runPass(file, {
        maxSizeMB: 0.18,
        maxWidthOrHeight: 1024,
        initialQuality: 0.88,
        maxIteration: 12,
        fileType: mime === 'image/png' && file.size > 180 * 1024 ? 'image/webp' : mime || undefined,
      });
    } else {
      // 'content': gallery, TinyMCE inline images, general Pustaka Media
      const preferredMime =
        mime === 'image/png' && file.size > 240 * 1024 ? 'image/webp' : mime || undefined;
      resultFile = await runPass(file, {
        maxSizeMB: 0.24,
        maxWidthOrHeight: 1600,
        initialQuality: 0.84,
        maxIteration: 12,
        fileType: preferredMime,
      });
    }

    const requiresStrictOgCap = profile === 'og' || profile === 'hero' || profile === 'cover';
    if (resultFile.size >= originalBytes && (!requiresStrictOgCap || originalBytes <= MAX_OG_BYTES)) {
      return {
        file,
        originalBytes,
        compressedBytes: originalBytes,
        wasCompressed: false,
      };
    }

    return {
      file: resultFile,
      originalBytes,
      compressedBytes: resultFile.size,
      wasCompressed: resultFile.size < originalBytes || resultFile.type !== file.type,
    };
  } catch {
    return {
      file,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
      skippedReason: 'fallback-original',
    };
  }
}
