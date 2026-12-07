import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { type PDFDocumentLoadingTask, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ProfileService } from '../../profile/data-access/profile.service';
import { profileErrorMessage } from '../../profile/data-access/profile-error';
import { PublicProfile } from '../../profile/data-access/profile.models';
import { ProfileImage } from '../../../shared/components/profile-image/profile-image';
import { PdfJsAdapter } from './pdfjs.adapter';
import { StartupSplashService } from '../../../core/startup/startup-splash.service';

const RESUME_ORIGIN = 'https://res.cloudinary.com';
const RESUME_PATH = /^\/([^/]+)\/raw\/upload\/(?:v\d+\/)?khalil-portfolio\/profile\/cv\/cv-[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.pdf$/i;

@Component({
  selector: 'app-home',
  imports: [ProfileImage],
  templateUrl: './home.html',
})
export class Home {
  private readonly profileService = inject(ProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly pdfJs = inject(PdfJsAdapter);
  private readonly startupSplash = inject(StartupSplashService);
  readonly profile = signal<PublicProfile | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly imageVersion = signal<number | null>(null);
  readonly resumePreviewOpen = signal(false);
  readonly resumeLoading = signal(false);
  readonly resumeError = signal('');
  readonly resumePage = signal(1);
  readonly resumePageCount = signal(0);
  @ViewChild('resumeCanvas') private resumeCanvas?: ElementRef<HTMLCanvasElement>;
  private resumeDocument: PDFDocumentProxy | null = null;
  private resumeLoadingTask: PDFDocumentLoadingTask | null = null;
  private resumeRenderTask: RenderTask | null = null;
  private resumeRequestId = 0;
  private previousBodyOverflow = '';
  private lastImageVersion = 0;

  constructor() {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.lastImageVersion = Math.max(Date.now(), this.lastImageVersion + 1);
    this.imageVersion.set(this.lastImageVersion);
    this.profileService.getPublicProfile().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.loading.set(false);
        this.startupSplash.homeProfileSettled();
      }),
    ).subscribe({
      next: (profile) => this.profile.set(profile),
      error: (error: unknown) => this.errorMessage.set(profileErrorMessage(error, 'read')),
    });
  }

  fullName(profile: PublicProfile): string {
    return [profile.firstName, profile.lastName].filter((part) => !!part?.trim()).join(' ');
  }

  imageAlt(profile: PublicProfile): string {
    const name = this.fullName(profile);
    return name ? `Photo de ${name}` : 'Photo de profil';
  }

  openResumePreview(): void {
    this.resumeRequestId++;
    this.previousBodyOverflow = this.document.body.style.overflow;
    this.resumePreviewOpen.set(true);
    this.resumeLoading.set(true);
    this.resumeError.set('');
    this.resumePage.set(1);
    this.resumePageCount.set(0);
    this.document.body.style.overflow = 'hidden';
    queueMicrotask(() => {
      this.document.querySelector<HTMLButtonElement>('.resume-close')?.focus();
      void this.loadResumeDocument();
    });
  }

  closeResumePreview(): void {
    this.resumeRequestId++;
    this.resumePreviewOpen.set(false);
    this.document.body.style.overflow = this.previousBodyOverflow;
    this.resumeRenderTask?.cancel();
    this.resumeRenderTask = null;
    void this.resumeLoadingTask?.destroy();
    this.resumeLoadingTask = null;
    void this.resumeDocument?.destroy();
    this.resumeDocument = null;
    queueMicrotask(() => this.document.querySelector<HTMLButtonElement>('.resume-preview-trigger')?.focus());
  }

  @HostListener('document:keydown.escape')
  onPreviewKeydown(): void {
    if (this.resumePreviewOpen()) this.closeResumePreview();
  }

  validatedResumeUrl(url: string | null, cloudName: string | null | undefined): string | null {
    if (!url || !cloudName || !/^[a-z\d_-]+$/i.test(cloudName)) return null;
    try {
      const parsed = new URL(url);
      const path = RESUME_PATH.exec(parsed.pathname);
      if (parsed.origin !== RESUME_ORIGIN || parsed.username || parsed.password || parsed.search || parsed.hash
        || !path || path[1] !== cloudName) return null;
      return parsed.href;
    } catch {
      return null;
    }
  }

  async showResumePage(pageNumber: number): Promise<void> {
    if (!this.resumeDocument || pageNumber < 1 || pageNumber > this.resumePageCount()) return;
    this.resumePage.set(pageNumber);
    const canvas = this.resumeCanvas?.nativeElement;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      this.resumeError.set('Impossible d’afficher l’aperçu du CV.');
      return;
    }

    this.resumeRenderTask?.cancel();
    const page = await this.resumeDocument.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const availableWidth = canvas.parentElement?.clientWidth || baseViewport.width;
    const scale = Math.min(1.5, availableWidth / baseViewport.width);
    const viewport = page.getViewport({ scale });
    const pixelRatio = this.document.defaultView?.devicePixelRatio || 1;
    canvas.width = Math.floor(viewport.width * pixelRatio);
    canvas.height = Math.floor(viewport.height * pixelRatio);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    this.resumeRenderTask = page.render({
      canvas,
      canvasContext: context,
      viewport,
      transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
    });
    try {
      await this.resumeRenderTask.promise;
    } catch (error: unknown) {
      if (!(error instanceof Error && error.name === 'RenderingCancelledException')) {
        this.resumeError.set('Impossible d’afficher l’aperçu du CV.');
      }
    }
  }

  private async loadResumeDocument(): Promise<void> {
    const requestId = this.resumeRequestId;
    const profile = this.profile();
    const url = this.validatedResumeUrl(profile?.resumeUrl ?? null, profile?.cloudinaryCloudName);
    if (!url) {
      this.resumeLoading.set(false);
      this.resumeError.set('Le lien du CV n’est pas valide.');
      return;
    }

    try {
      this.pdfJs.configureWorker(new URL('assets/pdfjs/pdf.worker.min.mjs', this.document.baseURI).toString());
      const documentTask = this.pdfJs.getDocument({ url, isEvalSupported: false, enableXfa: false });
      this.resumeLoadingTask = documentTask;
      const pdf = await documentTask.promise;
      if (!this.resumePreviewOpen() || this.resumeRequestId !== requestId || this.resumeLoadingTask !== documentTask) {
        await pdf.destroy();
        return;
      }
      this.resumeLoadingTask = null;
      this.resumeDocument = pdf;
      this.resumePageCount.set(pdf.numPages);
      await this.showResumePage(1);
    } catch {
      if (this.resumePreviewOpen() && this.resumeRequestId === requestId) {
        this.resumeError.set('Le CV n’a pas pu être chargé. Vérifiez votre connexion puis réessayez.');
      }
    } finally {
      if (this.resumeRequestId === requestId) this.resumeLoading.set(false);
    }
  }

  onPortraitPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch' || this.prefersReducedMotion()) return;
    const target = event.currentTarget as HTMLElement;
    const bounds = target.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    target.style.setProperty('--pointer-x', `${(x - 0.5) * 12}deg`);
    target.style.setProperty('--pointer-y', `${(0.5 - y) * 12}deg`);
    target.style.setProperty('--light-x', `${x * 100}%`);
    target.style.setProperty('--light-y', `${y * 100}%`);
  }

  resetPortraitPointer(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement;
    target.style.removeProperty('--pointer-x');
    target.style.removeProperty('--pointer-y');
    target.style.removeProperty('--light-x');
    target.style.removeProperty('--light-y');
  }

  private prefersReducedMotion(): boolean {
    return this.document?.defaultView?.matchMedia('(prefers-reduced-motion: reduce)')?.matches ?? true;
  }
}
