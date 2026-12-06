import { PdfJsAdapter } from './pdfjs.adapter';

function createMinimalPdf(): Uint8Array {
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << >> /Contents 4 0 R >>\nendobj\n',
    '4 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += object;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${offset.toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

describe('PdfJsAdapter real PDF.js worker integration', () => {
  it('loads a PDF with the shipped worker and renders its page to canvas', async () => {
    const workerConstructor = spyOn(window, 'Worker').and.callThrough();
    const adapter = new PdfJsAdapter();
    adapter.configureWorker(new URL('/assets/pdfjs/pdf.worker.min.mjs', document.baseURI).href);
    const loadingTask = adapter.getDocument({
      data: createMinimalPdf(),
      isEvalSupported: false,
      enableXfa: false,
    });

    try {
      const documentProxy = await loadingTask.promise;
      expect(documentProxy.numPages).toBe(1);
      expect(workerConstructor).toHaveBeenCalled();

      const page = await documentProxy.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      expect(context).not.toBeNull();

      const renderTask = page.render({
        canvas,
        canvasContext: context!,
        viewport,
      });
      await renderTask.promise;

      expect(canvas.width).toBeGreaterThan(0);
      expect(canvas.height).toBeGreaterThan(0);
    } finally {
      await loadingTask.destroy();
    }
  });
});
