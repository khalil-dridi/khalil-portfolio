import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ProfileService } from '../../profile/data-access/profile.service';
import { profileErrorMessage } from '../../profile/data-access/profile-error';
import { PublicProfile } from '../../profile/data-access/profile.models';
import { ProfileImage } from '../../../shared/components/profile-image/profile-image';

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
  private readonly sanitizer = inject(DomSanitizer);
  readonly profile = signal<PublicProfile | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly imageVersion = signal<number | null>(null);
  readonly resumePreviewOpen = signal(false);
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
      finalize(() => this.loading.set(false)),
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
    this.previousBodyOverflow = this.document.body.style.overflow;
    this.resumePreviewOpen.set(true);
    this.document.body.style.overflow = 'hidden';
    queueMicrotask(() => this.document.querySelector<HTMLButtonElement>('.resume-close')?.focus());
  }

  closeResumePreview(): void {
    this.resumePreviewOpen.set(false);
    this.document.body.style.overflow = this.previousBodyOverflow;
    queueMicrotask(() => this.document.querySelector<HTMLButtonElement>('.resume-preview-trigger')?.focus());
  }

  @HostListener('document:keydown.escape')
  onPreviewKeydown(): void {
    if (this.resumePreviewOpen()) this.closeResumePreview();
  }

  /**
   * Angular needs a trusted resource URL for iframe[src]. Trust is granted only after checking
   * the configured Cloudinary account and the exact raw PDF delivery path used by resume uploads.
   * The iframe navigates directly to Cloudinary, so the browser PDF viewer does not require CORS.
   */
  trustedResumeUrl(url: string | null, cloudName: string | null | undefined): SafeResourceUrl | null {
    const viewerUrl = this.resumeViewerUrl(url, cloudName);
    return viewerUrl ? this.sanitizer.bypassSecurityTrustResourceUrl(viewerUrl) : null;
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

  resumeViewerUrl(url: string | null, cloudName: string | null | undefined): string | null {
    const validated = this.validatedResumeUrl(url, cloudName);
    if (!validated) return null;
    const hashIndex = validated.indexOf('#');
    const base = hashIndex < 0 ? validated : validated.slice(0, hashIndex);
    const fragment = hashIndex < 0 ? '' : validated.slice(hashIndex + 1);
    const params = new URLSearchParams(fragment);
    params.set('navpanes', '0');
    params.set('pagemode', 'none');
    params.set('view', 'FitH');
    return `${base}#${params.toString()}`;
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
    return this.document?.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? false;
  }
}
