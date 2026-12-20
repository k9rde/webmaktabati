import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function countPdfPages(file: File): Promise<number | null> {
  try {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    const count = pdf.numPages;
    await loadingTask.destroy();
    return count > 0 ? count : null;
  } catch (err) {
    console.warn('Could not auto-count PDF pages:', err);
    return null;
  }
}

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export async function renderPdfPagesToImages(
  source: Blob | ArrayBuffer,
  options?: {
    targetWidth?: number;
    maxPages?: number;
    quality?: number;
    onProgress?: (done: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<{ pages: RenderedPdfPage[]; totalPages: number; truncated: boolean }> {
  const targetWidth = options?.targetWidth ?? 1600;
  const maxPages = options?.maxPages ?? 40;
  const quality = options?.quality ?? 0.9;

  const buffer = source instanceof Blob ? await source.arrayBuffer() : source;
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  const renderCount = Math.min(totalPages, maxPages);
  const pages: RenderedPdfPage[] = [];

  try {
    for (let i = 1; i <= renderCount; i++) {
      if (options?.signal?.aborted) {
        break;
      }

      const page = await pdf.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      const rawScale = targetWidth / Math.max(1, baseViewport.width);
      // Cap scale to avoid exhausting RAM on mobile browsers
      const scale = Math.min(Math.max(rawScale, 1.25), 2.6);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        page.cleanup();
        continue;
      }

      // White paper background for JPEG export and clean printing
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      pages.push({
        pageNumber: i,
        dataUrl,
        width: canvas.width,
        height: canvas.height,
      });

      // Release canvas backing memory immediately on mobile devices
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      options?.onProgress?.(i, renderCount);
    }
  } finally {
    await loadingTask.destroy();
  }

  return {
    pages,
    totalPages,
    truncated: totalPages > renderCount,
  };
}
