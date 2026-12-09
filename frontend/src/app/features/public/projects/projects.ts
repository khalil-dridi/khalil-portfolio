import { Component, ElementRef, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { Project } from './data-access/project.models';
import { ProjectService } from './data-access/project.service';
import { TranslatePipe, ContentTranslatePipe } from '../../../core/i18n/translate.pipe';

type ProjectModal = 'demo' | 'github' | 'description';
interface CarouselSlide { key: string; project: Project; index: number; clone: boolean; }

@Component({
  selector: 'app-projects',
  imports: [TranslatePipe, ContentTranslatePipe],
  templateUrl: './projects.html',
  styleUrl: './projects.scss',
})
export class Projects implements OnDestroy {
  private readonly api = inject(ProjectService);
  @ViewChild('projectDialog') private dialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('carouselViewport') set carouselViewportRef(ref: ElementRef<HTMLElement> | undefined) {
    this.viewport = ref?.nativeElement;
    this.observeCarousel();
  }
  @ViewChild('carouselTrack') set carouselTrackRef(ref: ElementRef<HTMLElement> | undefined) {
    this.track = ref?.nativeElement;
    this.observeCarousel();
  }
  readonly projects = signal<Project[]>([]);
  readonly activeIndex = signal(0);
  readonly trackIndex = signal(0);
  readonly trackOffset = signal(0);
  readonly trackTransitionEnabled = signal(true);
  readonly renderedSlides = computed<CarouselSlide[]>(() => {
    const projects = this.projects();
    if (projects.length < 2) return projects.map((project, index) => ({ key: `project-${project.id}`, project, index, clone: false }));
    return [
      { key: `clone-before-${projects.at(-1)!.id}`, project: projects.at(-1)!, index: projects.length - 1, clone: true },
      ...projects.map((project, index) => ({ key: `project-${project.id}`, project, index, clone: false })),
      { key: `clone-after-${projects[0].id}`, project: projects[0], index: 0, clone: true },
    ];
  });
  readonly loading = signal(true);
  readonly error = signal('');
  readonly selected = signal<Project | null>(null);
  readonly modal = signal<ProjectModal>('description');
  readonly videoPlaybackError = signal(false);
  private pointerStartX: number | null = null;
  private suppressCardClickUntil = 0;
  private suppressClickTimer?: ReturnType<typeof setTimeout>;
  private viewport?: HTMLElement;
  private track?: HTMLElement;
  private resizeObserver?: ResizeObserver;
  private normalizingTrack = false;
  private normalizationFrame?: number;

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getProjects().subscribe({
      next: (projects) => { this.projects.set(projects); this.activeIndex.set(0); this.trackIndex.set(projects.length > 1 ? 1 : 0); this.loading.set(false); this.updateTrackOffset(); },
      error: () => { this.error.set('Projects couldn’t load. Please try again.'); this.loading.set(false); },
    });
  }

  technologies(project: Project): string[] {
    return (project.technologies ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  }

  position(index: number): 'active' | 'previous' | 'next' | 'hidden' {
    const count = this.projects().length;
    if (count <= 1) return index === this.activeIndex() ? 'active' : 'hidden';
    const offset = (index - this.activeIndex() + count) % count;
    if (offset === 0) return 'active';
    if (offset === 1) return 'next';
    if (offset === count - 1) return 'previous';
    return 'hidden';
  }

  isTrackSlideActive(slidePosition: number): boolean { return slidePosition === this.trackIndex(); }
  isTrackSlidePrevious(slidePosition: number): boolean { return slidePosition === this.trackIndex() - 1; }
  isTrackSlideNext(slidePosition: number): boolean { return slidePosition === this.trackIndex() + 1; }
  isTrackSlideVisible(slidePosition: number): boolean { return Math.abs(slidePosition - this.trackIndex()) <= 1; }

  previous(): void {
    const count = this.projects().length;
    if (count > 1 && !this.normalizingTrack) {
      const current = this.activeIndex();
      this.activeIndex.set((current - 1 + count) % count);
      this.trackIndex.set(current === 0 ? 0 : current);
      this.updateTrackOffset();
    }
  }

  next(): void {
    const count = this.projects().length;
    if (count > 1 && !this.normalizingTrack) {
      const current = this.activeIndex();
      this.activeIndex.set((current + 1) % count);
      this.trackIndex.set(current === count - 1 ? count + 1 : current + 2);
      this.updateTrackOffset();
    }
  }

  goTo(index: number): void {
    if (!this.normalizingTrack && index >= 0 && index < this.projects().length) { this.activeIndex.set(index); this.trackIndex.set(this.projects().length > 1 ? index + 1 : 0); this.updateTrackOffset(); }
  }

  trackTransitionEnd(event: TransitionEvent): void {
    if (event.target !== this.track || event.propertyName !== 'transform') return;
    const count = this.projects().length;
    const position = this.trackIndex();
    if (count < 2 || (position !== 0 && position !== count + 1)) return;
    this.normalizingTrack = true;
    this.trackTransitionEnabled.set(false);
    this.trackIndex.set(position === 0 ? count : 1);
    this.updateTrackOffset();
    this.normalizationFrame = requestAnimationFrame(() => {
      this.normalizationFrame = undefined;
      this.normalizingTrack = false;
      this.trackTransitionEnabled.set(true);
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    if (this.normalizationFrame !== undefined) cancelAnimationFrame(this.normalizationFrame);
    if (this.suppressClickTimer) clearTimeout(this.suppressClickTimer);
  }

  private observeCarousel(): void {
    if (!this.viewport || !this.track) return;
    this.resizeObserver?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateTrackOffset());
      this.resizeObserver.observe(this.viewport);
      this.resizeObserver.observe(this.track);
    }
    this.updateTrackOffset();
  }

  private updateTrackOffset(): void {
    if (!this.viewport || !this.track) return;
    const firstSlide = this.track.firstElementChild as HTMLElement | null;
    const slideWidth = firstSlide?.getBoundingClientRect().width ?? 0;
    const viewportWidth = this.viewport.clientWidth;
    const gap = Number.parseFloat(getComputedStyle(this.track).columnGap) || 0;
    if (!slideWidth || !viewportWidth) return;
    this.trackOffset.set(viewportWidth / 2 - slideWidth / 2 - this.trackIndex() * (slideWidth + gap));
  }

  keydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') { event.preventDefault(); this.previous(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); this.next(); }
  }

  pointerDown(event: PointerEvent): void {
    if ((event.pointerType === 'touch' || event.pointerType === 'pen')
      && !(event.target as HTMLElement).closest('.project-actions, .carousel-arrow, .carousel-pagination, a')) {
      this.pointerStartX = event.clientX;
    }
  }

  pointerUp(event: PointerEvent): void {
    if (this.pointerStartX === null) return;
    const distance = event.clientX - this.pointerStartX;
    this.pointerStartX = null;
    if (Math.abs(distance) < 45) return;
    this.suppressCardClickUntil = Date.now() + 500;
    if (this.suppressClickTimer) clearTimeout(this.suppressClickTimer);
    this.suppressClickTimer = setTimeout(() => { this.suppressCardClickUntil = 0; }, 500);
    if (distance > 0) this.previous(); else this.next();
  }

  pointerCancel(): void { this.pointerStartX = null; }

  mediaUrl(url: string | null): string | null {
    if (!url) return null;
    if (/^(https?:|blob:|data:)/i.test(url)) return url;
    return `${url.startsWith('/') ? '' : '/'}${url}`;
  }

  open(project: Project, modal: ProjectModal): void {
    this.videoPlaybackError.set(false);
    this.selected.set(project);
    this.modal.set(modal);
    if (this.dialog && !this.dialog.nativeElement.open) this.dialog.nativeElement.showModal();
  }

  openCard(project: Project, event: MouseEvent): void {
    if (event.detail > 0 && Date.now() < this.suppressCardClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    this.open(project, 'description');
  }

  close(): void { this.dialog?.nativeElement.close(); this.selected.set(null); }
  backdrop(event: MouseEvent): void { if (event.target === this.dialog?.nativeElement) this.close(); }
  escape(event: Event): void { event.preventDefault(); this.close(); }

  githubUrl(project: Project): string | null {
    const url = project.githubUrl?.trim();
    return url && /^https?:\/\//i.test(url) ? url : null;
  }
}
