import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ProfileService } from '../../profile/data-access/profile.service';
import { profileErrorMessage } from '../../profile/data-access/profile-error';
import { PublicProfile } from '../../profile/data-access/profile.models';
import { ProfileImage } from '../../../shared/components/profile-image/profile-image';
import { ResumePdfViewerService } from './resume-pdf-viewer.service';
import { StartupSplashService } from '../../../core/startup/startup-splash.service';
import { ContentTranslatePipe, TranslatePipe } from '../../../core/i18n/translate.pipe';

const RESUME_ORIGIN = 'https://res.cloudinary.com';
const RESUME_PATH = /^\/([^/]+)\/raw\/upload\/(?:v\d+\/)?khalil-portfolio\/profile\/cv\/cv-[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.pdf$/i;

@Component({
  selector: 'app-home',
  imports: [ProfileImage, TranslatePipe, ContentTranslatePipe],
  providers: [ResumePdfViewerService],
  templateUrl: './home.html',
})
export class Home {
  private readonly profileService = inject(ProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly sanitizer = inject(DomSanitizer);
  readonly resumeReader = inject(ResumePdfViewerService);
  private readonly startupSplash = inject(StartupSplashService);
  readonly profile = signal<PublicProfile | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly imageVersion = signal<number | null>(null);
  readonly resumePreviewOpen = signal(false);
  readonly resumeDocumentUrl = signal('');
  readonly resumeDocumentResource = computed<SafeResourceUrl | null>(() => {
    const url = this.resumeDocumentUrl();
    const cloudName = this.profile()?.cloudinaryCloudName;
    const validatedUrl = this.validatedResumeUrl(url || null, cloudName);
    return validatedUrl ? this.sanitizer.bypassSecurityTrustResourceUrl(validatedUrl) : null;
  });
  readonly resumeDocumentName = signal('Curriculum vitæ');
  readonly resumeLoading = this.resumeReader.loading;
  readonly resumeError = this.resumeReader.error;
  readonly resumePage = this.resumeReader.page;
  readonly resumePageCount = this.resumeReader.pageCount;
  readonly resumeRendered = this.resumeReader.rendered;
  readonly resumeRetrying = this.resumeReader.retrying;
  readonly resumeZoom = this.resumeReader.zoom;
  @ViewChild('resumeDialog') private set resumeDialogRef(ref: ElementRef<HTMLDialogElement> | undefined) {
    if (!ref || !this.resumePreviewOpen() || ref.nativeElement.open) return;
    queueMicrotask(() => {
      if (!this.resumePreviewOpen() || !ref.nativeElement.isConnected) return;
      if (!ref.nativeElement.open) ref.nativeElement.showModal();
      ref.nativeElement.querySelector<HTMLButtonElement>('.resume-close')?.focus();
      const frame = this.resumeFrame?.nativeElement;
      const pages = this.resumePagesHost?.nativeElement;
      if (frame && pages) this.resumeReader.start(this.resumeDocumentUrl(), frame, pages);
    });
  }
  @ViewChild('resumeDocumentFrame') private resumeFrame?: ElementRef<HTMLElement>;
  @ViewChild('resumePages') private resumePagesHost?: ElementRef<HTMLElement>;
  private previousBodyOverflow = '';
  private returnFocusTo: HTMLElement | null = null;
  private lastImageVersion = 0;

  constructor() {
    this.loadProfile();
    this.destroyRef.onDestroy(() => { this.document.body.style.overflow = this.previousBodyOverflow; });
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

  openResumePreview(profile = this.profile()): void {
    if (this.resumePreviewOpen()) return;
    this.returnFocusTo = this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null;
    this.previousBodyOverflow = this.document.body.style.overflow;
    this.resumeDocumentUrl.set(this.validatedResumeUrl(profile?.resumeUrl ?? null, profile?.cloudinaryCloudName) ?? '');
    const name = profile ? this.fullName(profile) : '';
    this.resumeDocumentName.set(name ? `${name} — CV` : 'Curriculum vitæ');
    this.resumePreviewOpen.set(true);
    this.document.body.style.overflow = 'hidden';
  }

  closeResumePreview(): void {
    if (!this.resumePreviewOpen() || this.resumeClosing()) return;
    this.resumeClosing.set(true);
    const cleanup = this.resumeReader.dispose();
    const dialog = this.document.querySelector<HTMLDialogElement>('.resume-modal-dialog');
    dialog?.classList.add('is-closing');
    const reducedMotion = this.prefersReducedMotion();
    window.setTimeout(async () => {
      await cleanup;
      if (dialog?.open) dialog.close();
      this.resumePreviewOpen.set(false);
      this.resumeClosing.set(false);
      this.document.body.style.overflow = this.previousBodyOverflow;
      this.returnFocusTo?.focus();
      this.returnFocusTo = null;
    }, reducedMotion ? 0 : 240);
  }

  readonly resumeClosing = signal(false);

  onDialogCancel(event: Event): void {
    event.preventDefault();
    this.closeResumePreview();
  }

  onDialogClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeResumePreview();
  }

  retryResumePreview(): void { void this.resumeReader.retry(); }
  showResumePage(pageNumber: number): Promise<void> { return this.resumeReader.showPage(pageNumber); }
  setResumeZoom(delta: number): void { this.resumeReader.setZoom(delta); }

  @HostListener('document:keydown.escape')
  onPreviewKeydown(): void { if (this.resumePreviewOpen()) this.closeResumePreview(); }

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
