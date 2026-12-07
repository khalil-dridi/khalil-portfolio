import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { type PDFDocumentLoadingTask, type PDFDocumentProxy, type PDFPageProxy, type RenderTask } from 'pdfjs-dist';
import { PdfJsAdapter } from './pdfjs.adapter';

/** Owns PDF.js loading, page rendering, responsive sizing and reader recovery. */
@Injectable()
export class ResumePdfViewerService {
  private readonly document = inject(DOCUMENT);
  private readonly pdfJs = inject(PdfJsAdapter);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly pageCount = signal(0);
  readonly rendered = signal(false);
  readonly retrying = signal(false);
  readonly zoom = signal(1);

  private pdf: PDFDocumentProxy | null = null;
  private loadingTask: PDFDocumentLoadingTask | null = null;
  private readonly renderTasks = new Map<number, RenderTask>();
  private readonly renderingPages = new Map<number, number>();
  private readonly renderedPages = new Set<number>();
  private pageObserver?: IntersectionObserver;
  private resizeObserver?: ResizeObserver;
  private resizeFrame = 0;
  private lastFrameWidth = 0;
  private requestId = 0;
  private renderRequestId = 0;
  private frame?: HTMLElement;
  private pagesHost?: HTMLElement;
  private source = '';

  constructor() {
    this.destroyRef.onDestroy(() => { void this.dispose(); });
  }

  start(source: string, frame: HTMLElement, pagesHost: HTMLElement): void {
    if (this.pdf || this.loadingTask) return;
    this.source = source;
    this.frame = frame;
    this.pagesHost = pagesHost;
    this.loading.set(true);
    this.error.set('');
    this.page.set(1);
    this.pageCount.set(0);
    this.rendered.set(false);
    this.zoom.set(1);
    this.observeViewport();
    void this.loadDocument();
  }

  async retry(): Promise<void> {
    if (this.retrying()) return;
    this.retrying.set(true);
    this.error.set('');
    this.loading.set(true);
    this.rendered.set(false);
    this.page.set(1);
    this.pageCount.set(0);
    this.requestId++;
    this.renderRequestId++;
    this.cancelRenderTasks();
    await this.destroyDocument();
    this.pagesHost?.replaceChildren();
    this.renderedPages.clear();
    void this.loadDocument();
  }

  async dispose(): Promise<void> {
    this.requestId++;
    this.renderRequestId++;
    this.pageObserver?.disconnect();
    this.resizeObserver?.disconnect();
    if (this.resizeFrame) cancelAnimationFrame(this.resizeFrame);
    this.cancelRenderTasks();
    await this.destroyDocument();
    this.pagesHost?.replaceChildren();
    this.renderedPages.clear();
    this.loading.set(false);
    this.rendered.set(false);
    this.frame = undefined;
    this.pagesHost = undefined;
    this.lastFrameWidth = 0;
  }

  async showPage(pageNumber: number): Promise<void> {
    if (!this.pdf || pageNumber < 1 || pageNumber > this.pageCount()) return;
    this.page.set(pageNumber);
    this.pagesHost?.querySelector<HTMLElement>(`.resume-page[data-page="${pageNumber}"]`)
      ?.scrollIntoView({ behavior: this.prefersReducedMotion() ? 'instant' : 'smooth', block: 'start' });
    await this.renderNearbyPages(pageNumber);
  }

  setZoom(delta: number): void {
    const nextZoom = Math.min(2, Math.max(0.75, Number((this.zoom() + delta).toFixed(2))));
    if (nextZoom === this.zoom()) return;
    this.zoom.set(nextZoom);
    this.renderRequestId++;
    this.cancelRenderTasks();
    for (const page of this.renderedPages) this.clearCanvas(page);
    this.renderedPages.clear();
    void this.renderNearbyPages();
  }

  private async loadDocument(): Promise<void> {
    const requestId = ++this.requestId;
    if (!this.source) {
      this.error.set('Le lien du CV n’est pas valide.');
      this.loading.set(false);
      this.retrying.set(false);
      return;
    }
    try {
      this.pdfJs.configureWorker(new URL('assets/pdfjs/pdf.worker.min.mjs', this.document.baseURI).toString());
      const task = this.pdfJs.getDocument({ url: this.source, isEvalSupported: false, enableXfa: false });
      this.loadingTask = task;
      const pdf = await task.promise;
      if (this.requestId !== requestId || this.loadingTask !== task) {
        await pdf.destroy();
        return;
      }
      this.loadingTask = null;
      this.pdf = pdf;
      this.pageCount.set(pdf.numPages);
      if (!pdf.numPages) throw new Error('The PDF has no pages');
      this.makePageCanvases();
      let firstPageRendered = false;
      for (let attempt = 0; attempt < 30 && !firstPageRendered; attempt++) {
        firstPageRendered = await this.renderPage(1);
        if (!firstPageRendered && !this.error()) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      if (!firstPageRendered && !this.error()) throw new Error('The first page could not be rendered');
    } catch {
      if (this.requestId === requestId) {
        this.error.set('Le CV n’a pas pu être chargé. Vérifiez votre connexion puis réessayez.');
        this.loading.set(false);
        this.retrying.set(false);
      }
    }
  }

  private observeViewport(): void {
    const frame = this.frame;
    if (!frame) return;
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(() => {
      if (this.resizeFrame) cancelAnimationFrame(this.resizeFrame);
      this.resizeFrame = requestAnimationFrame(() => {
        this.resizeFrame = 0;
        const width = frame.clientWidth;
        if (this.lastFrameWidth && Math.abs(width - this.lastFrameWidth) > 1) {
          this.renderRequestId++;
          this.cancelRenderTasks();
          for (const page of this.renderedPages) this.clearCanvas(page);
          this.renderedPages.clear();
        }
        this.lastFrameWidth = width;
        void this.renderNearbyPages();
      });
    });
    this.resizeObserver.observe(frame);
  }

  private observePages(): void {
    const host = this.pagesHost;
    if (!host) return;
    this.pageObserver?.disconnect();
    this.pageObserver = new IntersectionObserver((entries) => {
      let mostVisiblePage = 0;
      let highestRatio = 0;
      for (const entry of entries) {
        const pageNumber = Number((entry.target as HTMLElement).dataset['page']);
        if (!pageNumber || !entry.isIntersecting) continue;
        void this.renderNearbyPages(pageNumber);
        if (entry.intersectionRatio > highestRatio) {
          highestRatio = entry.intersectionRatio;
          mostVisiblePage = pageNumber;
        }
      }
      if (mostVisiblePage) this.page.set(mostVisiblePage);
    }, { root: this.frame, threshold: [0, 0.25, 0.6] });
    host.querySelectorAll<HTMLElement>('[data-page]').forEach((element) => this.pageObserver?.observe(element));
  }

  private async renderNearbyPages(center = this.page()): Promise<void> {
    if (!this.pdf || !this.pagesHost) return;
    for (const page of this.renderedPages) {
      if (page >= center - 1 && page <= center + 1) continue;
      this.clearCanvas(page);
      this.renderedPages.delete(page);
    }
    const requests: Promise<void>[] = [];
    for (let page = Math.max(1, center - 1); page <= Math.min(this.pageCount(), center + 1); page++) {
      if (!this.renderedPages.has(page) && !this.renderingPages.has(page)) requests.push(this.renderPage(page).then(() => undefined));
    }
    await Promise.all(requests);
  }

  private async renderPage(pageNumber: number): Promise<boolean> {
    const pdf = this.pdf;
    const host = this.pagesHost;
    const canvas = host?.querySelector<HTMLCanvasElement>(`canvas[data-page="${pageNumber}"]`);
    const frame = this.frame;
    if (!pdf || !canvas || !frame) return false;
    const requestId = this.renderRequestId;
    this.renderingPages.set(pageNumber, requestId);
    let task: RenderTask | undefined;
    try {
      const page: PDFPageProxy = await pdf.getPage(pageNumber);
      if (requestId !== this.renderRequestId || pdf !== this.pdf) return false;
      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = Math.max(0, frame.clientWidth - 32);
      if (!availableWidth) return false;
      const viewport = page.getViewport({ scale: Math.min(3, availableWidth / baseViewport.width * this.zoom()) });
      const dpr = Math.min(this.document.defaultView?.devicePixelRatio || 1, 1.75);
      const ratio = Math.max(0.5, Math.min(dpr, Math.sqrt(4_500_000 / (viewport.width * viewport.height))));
      canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
      canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas 2D context is unavailable');
      task = page.render({ canvas, canvasContext: context, viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      this.renderTasks.set(pageNumber, task);
      await task.promise;
      if (requestId !== this.renderRequestId || pdf !== this.pdf) return false;
      this.renderedPages.add(pageNumber);
      canvas.closest('.resume-page')?.classList.add('is-rendered');
      if (pageNumber === 1 && !this.rendered()) {
        this.rendered.set(true);
        this.loading.set(false);
        this.retrying.set(false);
      }
      return true;
    } catch (error: unknown) {
      if (!(error instanceof Error && error.name === 'RenderingCancelledException') && requestId === this.renderRequestId) {
        this.error.set('Impossible d’afficher le CV. Vérifiez votre connexion puis réessayez.');
        this.loading.set(false);
        this.retrying.set(false);
      }
      return false;
    } finally {
      if (this.renderTasks.get(pageNumber) === task) this.renderTasks.delete(pageNumber);
      if (this.renderingPages.get(pageNumber) === requestId) this.renderingPages.delete(pageNumber);
    }
  }

  private makePageCanvases(): void {
    if (!this.pagesHost) return;
    this.pagesHost.replaceChildren();
    for (let page = 1; page <= this.pageCount(); page++) {
      const section = this.document.createElement('section');
      section.className = 'resume-page';
      section.dataset['page'] = String(page);
      section.setAttribute('aria-label', `Page ${page}`);
      const canvas = this.document.createElement('canvas');
      canvas.className = 'resume-pdf-canvas';
      canvas.dataset['page'] = String(page);
      canvas.setAttribute('aria-label', `Page ${page} du CV`);
      section.append(canvas);
      this.pagesHost.append(section);
    }
    this.observePages();
  }

  private clearCanvas(page: number): void {
    const canvas = this.pagesHost?.querySelector<HTMLCanvasElement>(`canvas[data-page="${page}"]`);
    if (!canvas) return;
    canvas.width = 0;
    canvas.height = 0;
    canvas.closest('.resume-page')?.classList.remove('is-rendered');
  }

  private cancelRenderTasks(): void {
    this.renderTasks.forEach((task) => task.cancel());
    this.renderTasks.clear();
    this.renderingPages.clear();
  }

  private async destroyDocument(): Promise<void> {
    const task = this.loadingTask;
    const pdf = this.pdf;
    this.loadingTask = null;
    this.pdf = null;
    await Promise.allSettled([
      task?.destroy(),
      typeof pdf?.destroy === 'function' ? pdf.destroy() : undefined,
    ].filter(Boolean) as Promise<unknown>[]);
  }

  private prefersReducedMotion(): boolean {
    return this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? true;
  }
}
