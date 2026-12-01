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

  trustedResumeUrl(url: string | null): SafeResourceUrl | null {
    const validated = this.validatedResumeUrl(url);
    return validated ? this.sanitizer.bypassSecurityTrustResourceUrl(validated) : null;
  }

  validatedResumeUrl(url: string | null): string | null {
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.origin !== RESUME_ORIGIN || parsed.username || parsed.password) return null;
      return parsed.href;
    } catch {
      return null;
    }
  }

  resumeViewerUrl(url: string | null): string | null {
    const validated = this.validatedResumeUrl(url);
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
