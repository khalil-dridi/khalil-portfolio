import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Project } from './data-access/project.models';
import { Projects } from './projects';
import { isolateTestLanguage } from '../../../../../test-support/test-language';

describe('Projects', () => {
  isolateTestLanguage('en');
  let fixture: ComponentFixture<Projects>;
  let http: HttpTestingController;

  const project: Project = {
    id: 7,
    title: 'Portfolio API',
    description: 'A complete project description for the portfolio API.',
    technologies: 'Angular, Spring Boot, MySQL',
    backgroundImageUrl: null,
    demoVideoUrl: '/api/projects/7/video',
    githubUrl: 'https://github.com/example/portfolio-api',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Projects],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Projects);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('shows loading, then renders a responsive cover and technology badges', () => {
    expect(fixture.componentInstance.loading()).toBeTrue();
    const request = http.expectOne('/api/projects');
    expect(request.request.method).toBe('GET');
    request.flush([project]);
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBeFalse();
    expect(fixture.nativeElement.querySelector('h2')?.textContent).toContain('Portfolio API');
    expect(fixture.nativeElement.querySelectorAll('.project-card .technology-list li').length).toBe(3);
    expect(fixture.nativeElement.querySelector('.project-cover img')).toBeNull();
    expect(fixture.nativeElement.querySelector('.cover-fallback')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.project-actions button').length).toBe(3);
  });

  it('limits card technology badges and reports the remaining count', () => {
    http.expectOne('/api/projects').flush([{ ...project, backgroundImageUrl: '/uploads/cover.png', technologies: 'Angular, Spring Boot, MySQL, Docker, AWS' }]);
    fixture.detectChanges();
    const badges = fixture.nativeElement.querySelectorAll('.card-technologies li');
    expect(badges.length).toBe(4);
    expect(badges[3].textContent.trim()).toBe('+2');
    const image: HTMLImageElement = fixture.nativeElement.querySelector('.project-cover img');
    expect(image.src).toContain('/uploads/cover.png');
    expect(image.getAttribute('loading')).toBe('lazy');
  });

  it('slides the horizontal track with arrows, keyboard and pagination and wraps around', () => {
    http.expectOne('/api/projects').flush([
      { ...project, backgroundImageUrl: '/cover-one.png' },
      { ...project, id: 8, title: 'Project Two', backgroundImageUrl: '/cover-two.png' },
      { ...project, id: 9, title: 'Project Three', backgroundImageUrl: '/cover-three.png' },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.position(0)).toBe('active');
    expect(fixture.componentInstance.position(1)).toBe('next');
    expect(fixture.componentInstance.position(2)).toBe('previous');
    const track: HTMLElement = fixture.nativeElement.querySelector('.carousel-track');
    expect(track.children.length).toBe(5); // Three projects plus boundary clones.
    expect(track.style.transform).toContain('translateX(');
    expect(fixture.nativeElement.querySelectorAll('.carousel-slide[aria-hidden="true"]').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.project-card-open').length).toBe(3);
    const activeImage: HTMLImageElement = fixture.nativeElement.querySelector('.project-card.is-active .project-cover img');
    const sideImage: HTMLImageElement = fixture.nativeElement.querySelector('.project-card.is-next .project-cover img');
    expect(getComputedStyle(activeImage).filter).toContain('blur(0px)');
    expect(getComputedStyle(sideImage).filter).toContain('blur(3.5px)');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.project-card.is-next .project-actions button')).filter).toBe('none');
    fixture.nativeElement.querySelector('.next-arrow').click();
    expect(fixture.componentInstance.activeIndex()).toBe(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.project-card.is-active .project-cover img').getAttribute('src')).toContain('cover-two.png');
    expect(fixture.nativeElement.querySelector('.project-card.is-active .project-cover img')).not.toBeNull();
    expect(getComputedStyle(fixture.nativeElement.querySelector('.project-card.is-active .project-cover img')).transitionProperty).toContain('filter');
    expect(fixture.nativeElement.querySelector('.carousel-track').style.transform).not.toBe('translateX(0px)');

    fixture.nativeElement.querySelector('.next-arrow').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(fixture.componentInstance.activeIndex()).toBe(2);
    fixture.nativeElement.querySelectorAll('.carousel-pagination button')[0].click();
    expect(fixture.componentInstance.activeIndex()).toBe(0);
    fixture.nativeElement.querySelector('.previous-arrow').click();
    expect(fixture.componentInstance.activeIndex()).toBe(2);
  });

  it('keeps carousel navigation valid with one or two projects', () => {
    http.expectOne('/api/projects').flush([project, { ...project, id: 8, title: 'Project Two' }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.position(0)).toBe('active');
    expect(fixture.componentInstance.position(1)).toBe('next');
    fixture.componentInstance.next();
    expect(fixture.componentInstance.activeIndex()).toBe(1);
    fixture.componentInstance.next();
    expect(fixture.componentInstance.activeIndex()).toBe(0);

    fixture.componentInstance.projects.set([project]);
    fixture.componentInstance.next();
    expect(fixture.componentInstance.activeIndex()).toBe(0);
    expect(fixture.componentInstance.position(0)).toBe('active');
  });

  it('keeps cards flat on mouse movement and lays actions out with wrapping flexbox', () => {
    http.expectOne('/api/projects').flush([project, { ...project, id: 8, title: 'Project Two' }]);
    fixture.detectChanges();
    const card: HTMLElement = fixture.nativeElement.querySelector('.project-card.is-active');
    const before = getComputedStyle(card).transform;
    expect(before).toBe('none');
    fixture.nativeElement.querySelector('.project-carousel').dispatchEvent(new MouseEvent('mousemove', {
      bubbles: true, clientX: 600, clientY: 240,
    }));
    expect(getComputedStyle(card).transform).toBe(before);

    const actions: HTMLElement = fixture.nativeElement.querySelector('.project-card.is-active .project-actions');
    expect(getComputedStyle(actions).display).toBe('flex');
    expect(getComputedStyle(actions).flexWrap).toBe('wrap');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('.project-card.is-active .project-actions button')) as HTMLElement[];
    expect(buttons.length).toBe(3);
    for (const button of buttons) {
      expect(getComputedStyle(button).position).toBe('static');
      expect(getComputedStyle(button).minHeight).toBe('42px');
    }
  });

  it('normalizes the track after wrapping without changing the active project', () => {
    http.expectOne('/api/projects').flush([
      project,
      { ...project, id: 8, title: 'Project Two' },
      { ...project, id: 9, title: 'Project Three' },
    ]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.previous();
    fixture.detectChanges();
    expect(component.activeIndex()).toBe(2);
    expect(component.trackIndex()).toBe(0);
    component.trackTransitionEnd({ target: fixture.nativeElement.querySelector('.carousel-track'), propertyName: 'transform' } as unknown as TransitionEvent);
    fixture.detectChanges();
    expect(component.trackIndex()).toBe(3);
    expect(component.activeIndex()).toBe(2);
  });

  it('shows a useful empty state when the API returns no projects', () => {
    http.expectOne('/api/projects').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Good things are in progress');
  });

  it('shows an error and retries the public projects request', () => {
    http.expectOne('/api/projects').flush('Unavailable', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Projects couldn’t load');

    fixture.nativeElement.querySelector('.state-card button').click();
    fixture.detectChanges();
    http.expectOne('/api/projects').flush([project]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Portfolio API');
  });

  it('opens the demo, repository and details dialogs and closes them accessibly', () => {
    http.expectOne('/api/projects').flush([project]);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.project-actions button');
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');

    buttons[0].click();
    fixture.detectChanges();
    expect(dialog.open).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('PROJECT DEMO');
    expect(fixture.nativeElement.querySelector('video')?.getAttribute('src')).toBe('/api/projects/7/video');
    expect(fixture.nativeElement.querySelector('video')?.getAttribute('preload')).toBe('metadata');
    fixture.nativeElement.querySelector('video')?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('This demo video could not be loaded');
    fixture.nativeElement.querySelector('.modal-close').click();
    fixture.detectChanges();

    buttons[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Open GitHub Repository');
    const repositoryLink: HTMLAnchorElement = fixture.nativeElement.querySelector('.github-open');
    expect(repositoryLink.href).toBe(project.githubUrl!);
    expect(repositoryLink.target).toBe('_blank');
    expect(repositoryLink.rel).toContain('noopener');
    fixture.nativeElement.querySelector('.modal-close').click();
    fixture.detectChanges();

    buttons[2].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(project.description);
    expect(Array.from(fixture.nativeElement.querySelectorAll('.detail-technologies li')).map((node: any) => node.textContent.trim()))
      .toEqual(['Angular', 'Spring Boot', 'MySQL']);
    fixture.nativeElement.querySelector('.modal-close').click();
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();
  });

  it('opens the description from neighboring cards and maps clone previews to the matching project', () => {
    http.expectOne('/api/projects').flush([
      project,
      { ...project, id: 8, title: 'Project Two' },
      { ...project, id: 9, title: 'Project Three' },
    ]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const cardTargets = fixture.nativeElement.querySelectorAll('.project-card-open') as NodeListOf<HTMLButtonElement>;
    expect(cardTargets.length).toBe(3);
    const previousClone = fixture.nativeElement.querySelector('.carousel-track > .carousel-slide:first-child .project-card-open') as HTMLButtonElement;
    expect(previousClone).not.toBeNull();
    previousClone.click();
    fixture.detectChanges();
    expect(component.selected()?.id).toBe(9);
    expect(component.modal()).toBe('description');
    component.close();
    fixture.detectChanges();

    const previousTarget = fixture.nativeElement.querySelector('.project-card.is-previous .project-card-open') as HTMLButtonElement;
    previousTarget.click();
    fixture.detectChanges();
    expect(component.selected()?.id).toBe(9);
    expect(component.modal()).toBe('description');
    component.close();
    fixture.detectChanges();

    const activeTarget = fixture.nativeElement.querySelector('.project-card.is-active .project-card-open') as HTMLButtonElement;
    activeTarget.dispatchEvent(new MouseEvent('click', { detail: 0, bubbles: true }));
    fixture.detectChanges();
    expect(component.selected()?.id).toBe(7);
    expect(component.modal()).toBe('description');
  });

  it('shows unavailable states for missing demo and repository links', () => {
    http.expectOne('/api/projects').flush([{ ...project, demoVideoUrl: null, githubUrl: null }]);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.project-actions button');
    buttons[0].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No demo available yet');
    fixture.nativeElement.querySelector('.modal-close').click();
    fixture.detectChanges();
    buttons[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Repository link not available');
    expect(fixture.nativeElement.querySelector('.github-open')).toBeNull();
  });

  it('swipes the carousel, ignores tiny movements and cancels pointer tracking', () => {
    http.expectOne('/api/projects').flush([
      project,
      { ...project, id: 8, title: 'Project Two' },
      { ...project, id: 9, title: 'Project Three' },
      { ...project, id: 10, title: 'Project Four' },
    ]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.position(2)).toBe('hidden');
    expect(component.position(3)).toBe('previous');
    component.goTo(-1);
    component.goTo(99);
    expect(component.activeIndex()).toBe(0);
    component.keydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.activeIndex()).toBe(3);

    const carousel: HTMLElement = fixture.nativeElement.querySelector('.project-carousel');
    carousel.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: 200, bubbles: true }));
    carousel.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', clientX: 120, bubbles: true }));
    expect(component.activeIndex()).toBe(0);
    carousel.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'pen', clientX: 80, bubbles: true }));
    carousel.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'pen', clientX: 160, bubbles: true }));
    expect(component.activeIndex()).toBe(3);
    carousel.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: 100, bubbles: true }));
    carousel.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', clientX: 110, bubbles: true }));
    expect(component.activeIndex()).toBe(3);
    carousel.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: 100, bubbles: true }));
    component.pointerCancel();
    carousel.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', clientX: 10, bubbles: true }));
    expect(component.activeIndex()).toBe(3);
    component.pointerDown({ pointerType: 'mouse', clientX: 10, target: document.createElement('div') } as unknown as PointerEvent);
  });

  it('does not open a project after a touch swipe generated a click', () => {
    http.expectOne('/api/projects').flush([project, { ...project, id: 8, title: 'Project Two' }]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const carousel: HTMLElement = fixture.nativeElement.querySelector('.project-carousel');
    const surface = fixture.nativeElement.querySelector('.project-card-open') as HTMLButtonElement;
    carousel.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: 200, bubbles: true }));
    carousel.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', clientX: 100, bubbles: true }));
    component.openCard(project, new MouseEvent('click', { detail: 1 }));
    fixture.detectChanges();
    expect(component.activeIndex()).toBe(1);
    expect(component.selected()).toBeNull();
    expect((fixture.nativeElement.querySelector('dialog') as HTMLDialogElement).open).toBeFalse();
    expect(surface).toBeTruthy();
  });

  it('normalizes media URLs and closes dialogs from the backdrop', () => {
    http.expectOne('/api/projects').flush([{ ...project, backgroundImageUrl: 'uploads/cover.png', githubUrl: 'github.com/example' }]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.mediaUrl(null)).toBeNull();
    expect(component.mediaUrl('https://cdn.example/a.png')).toBe('https://cdn.example/a.png');
    expect(component.mediaUrl('uploads/cover.png')).toBe('/uploads/cover.png');
    expect(component.githubUrl({ ...project, githubUrl: 'not-a-url' })).toBeNull();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    component.open(project, 'description');
    fixture.detectChanges();
    expect(dialog.open).toBeTrue();
    component.backdrop({ target: dialog } as unknown as MouseEvent);
    expect(component.selected()).toBeNull();
    component.open(project, 'description');
    const cancel = new Event('cancel', { cancelable: true });
    spyOn(cancel, 'preventDefault');
    component.escape(cancel);
    expect(cancel.preventDefault).toHaveBeenCalled();
    expect(component.technologies({ ...project, technologies: null })).toEqual([]);
  });
});
