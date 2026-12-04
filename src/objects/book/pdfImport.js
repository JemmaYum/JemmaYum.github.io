import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function openPdf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data: bytes });
  const pdfDoc = await task.promise;
  return {
    pageCount: pdfDoc.numPages,
    async renderPage(number) {
      const page = await pdfDoc.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2.5, 1800 / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: context, canvas, viewport, background: '#ffffff' }).promise;
      const blob = await new Promise((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('PDF 页面转图片失败')), 'image/jpeg', 0.9));
      page.cleanup();
      return blob;
    },
    close() { pdfDoc.cleanup(); task.destroy(); },
  };
}
