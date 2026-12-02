import { Injectable } from '@angular/core';
import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask } from 'pdfjs-dist';

@Injectable({ providedIn: 'root' })
export class PdfJsAdapter {
  configureWorker(workerSrc: string): void {
    GlobalWorkerOptions.workerSrc = workerSrc;
  }

  getDocument(source: Parameters<typeof getDocument>[0]): PDFDocumentLoadingTask {
    return getDocument(source);
  }
}
