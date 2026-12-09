import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Project } from './data-access/project.models';
import { Projects } from './projects';
import { isolateTestLanguage } from '../../../../../test-support/test-language';
import { DynamicContentTranslationService } from '../../../core/i18n/dynamic-content-translation.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ThemeService } from '../../../core/theme/theme.service';

describe('Projects', () => {
  isolateTestLanguage('en');
  let fixture: ComponentFixture<Projects>;
  let http: HttpTestingController;
  let previousTheme: string | null;
  let previousAccent: string | null;
  let previousThemeAttribute: string | undefined;
  let previousAccentAttribute: string | undefined;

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
    previousTheme = localStorage.getItem('portfolio-theme');
    previousAccent = localStorage.getItem('portfolio-accent');
    previousThemeAttribute = document.documentElement.dataset['theme'];
    previousAccentAttribute = document.documentElement.dataset['accent'];
    localStorage.removeItem('portfolio-theme');
    localStorage.removeItem('portfolio-accent');
    TestBed.configureTestingModule({
      imports: [Projects],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Projects);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    if (previousTheme === null) localStorage.removeItem('portfolio-theme'); else localStorage.setItem('portfolio-theme', previousTheme);
    if (previousAccent === null) localStorage.removeItem('portfolio-accent'); else localStorage.setItem('portfolio-accent', previousAccent);
    if (previousThemeAttribute === undefined) delete document.documentElement.dataset['theme']; else document.documentElement.dataset['theme'] = previousThemeAttribute;
    if (previousAccentAttribute === undefined) delete document.documentElement.dataset['accent']; else document.documentElement.dataset['accent'] = previousAccentAttribute;
  });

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

  it('updates project translations immediately in the card labels and open description dialog', () => {
    http.expectOne('/api/projects').flush([project]);
    fixture.detectChanges();
    const i18n = TestBed.inject(I18nService);
    const content = TestBed.inject(DynamicContentTranslationService);
    const originalTranslate = content.translate.bind(content);
    expect(fixture.nativeElement.querySelector('.project-copy h2').textContent.trim()).toBe(project.title);
    spyOn(content, 'translate').and.callFake((entity, id, field, original) => {
      if (entity === 'PROJECTS' && id === project.id) return `${i18n.language().toUpperCase()}: ${original}`;
      return originalTranslate(entity, id, field, original);
    });
    i18n.setLanguage('fr');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.project-copy h2').textContent.trim()).toBe(`FR: ${project.title}`);
    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.project-copy h2').textContent.trim()).toBe(`EN: ${project.title}`);
    expect(fixture.nativeElement.querySelector('.project-description')).toBeNull();
    expect(fixture.nativeElement.querySelector('.project-card-open').getAttribute('aria-label')).toContain(`EN: ${project.title}`);
    fixture.nativeElement.querySelector('.project-actions button:last-child').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.dialog-panel h2').textContent.trim()).toBe(`EN: ${project.title}`);
    expect(fixture.nativeElement.querySelector('.description-text').textContent.trim()).toBe(`EN: ${project.description}`);
    expect(content.translate).toHaveBeenCalledWith('PROJECTS', project.id, 'title', project.title);
    expect(content.translate).toHaveBeenCalledWith('PROJECTS', project.id, 'description', project.description);
    const selected = fixture.componentInstance.selected();
    i18n.setLanguage('fr');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.description-text').textContent.trim()).toBe(`FR: ${project.description}`);
    expect(fixture.componentInstance.selected()).toBe(selected);
    expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.description-text').textContent.trim()).toBe(`EN: ${project.description}`);
  });

  it('uses theme tokens for card text, surfaces, borders, and the selected accent', async () => {
    http.expectOne('/api/projects').flush([project]);
    fixture.detectChanges();
    const theme = TestBed.inject(ThemeService);
    const title = fixture.nativeElement.querySelector('.project-copy h2') as HTMLElement;
    const card = fixture.nativeElement.querySelector('.project-card') as HTMLElement;
    const darkTitle = getComputedStyle(title).color;
    const darkSurface = getComputedStyle(card).backgroundColor;
    theme.toggleMode();
    fixture.detectChanges();
    expect(getComputedStyle(title).color).not.toBe(darkTitle);
    expect(getComputedStyle(title).color).toBe('rgb(17, 24, 39)');
    fixture.nativeElement.querySelector('.project-actions button:last-child').click();
    fixture.detectChanges();
    const description = fixture.nativeElement.querySelector('.description-text') as HTMLElement;
    expect(getComputedStyle(description).color).toBe('rgb(97, 107, 125)');
    expect(getComputedStyle(card).backgroundColor).not.toBe(darkSurface);
    const kicker = fixture.nativeElement.querySelector('.project-kicker') as HTMLElement;
    const previousAccent = getComputedStyle(kicker).color;
    const primaryAction = fixture.nativeElement.querySelector('.project-actions .primary-action') as HTMLElement;
    const previousActionAccent = getComputedStyle(primaryAction).backgroundColor;
    theme.setAccent('green');
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve, 400));
    fixture.detectChanges();
    expect(getComputedStyle(kicker).color).not.toBe(previousAccent);
    expect(getComputedStyle(primaryAction).backgroundColor).not.toBe(previousActionAccent);
  });

  it('keeps long titles, technology badges, and all actions visible while retaining full detail copy', () => {
    const longTitle = 'A very long portfolio project title that must wrap across multiple lines on small screens';
    const longDescription = 'A detailed project description. '.repeat(30).trimEnd();
    const technologies = 'A technology label with an unusually long name, Angular, Spring Boot, MySQL';
    http.expectOne('/api/projects').flush([{ ...project, title: longTitle, description: longDescription, technologies }]);
    fixture.detectChanges();
    const viewport = fixture.nativeElement.querySelector('.carousel-viewport') as HTMLElement;
    const card = fixture.nativeElement.querySelector('.project-card.is-active') as HTMLElement;
    const title = fixture.nativeElement.querySelector('.project-copy h2') as HTMLElement;
    expect(title.textContent.trim()).toBe(longTitle);
    expect(fixture.nativeElement.querySelector('.project-description')).toBeNull();
    expect(getComputedStyle(title).display).toBe('block');
    expect(getComputedStyle(title).overflow).toBe('visible');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.card-technologies li')).whiteSpace).toBe('normal');
    expect(card.scrollHeight).toBeLessThanOrEqual(viewport.scrollHeight);
    const actions = fixture.nativeElement.querySelectorAll('.project-card.is-active .project-actions button') as NodeListOf<HTMLButtonElement>;
    expect(actions.length).toBe(3);
    for (const action of Array.from(actions)) expect(getComputedStyle(action).minHeight).toBe('46px');
    actions[2].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.description-text').textContent.trim()).toBe(longDescription);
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
    expect(fixture.nativeElement.querySelectorAll('.carousel-slide[aria-hidden="true"]').length).toBe(3);
    expect(fixture.nativeElement.querySelectorAll('.project-card-open').length).toBe(3);
    const previousArrow = fixture.nativeElement.querySelector('.previous-arrow') as HTMLButtonElement;
    const nextArrow = fixture.nativeElement.querySelector('.next-arrow') as HTMLButtonElement;
    expect(previousArrow.getAttribute('aria-label')).toBeTruthy();
    expect(previousArrow.querySelector('svg path')).not.toBeNull();
    expect(nextArrow.querySelector('svg path')).not.toBeNull();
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

  it('normalizes both clone boundaries in a two-project carousel', async () => {
    http.expectOne('/api/projects').flush([project, { ...project, id: 8, title: 'Project Two' }]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const track = fixture.nativeElement.querySelector('.carousel-track') as HTMLElement;
    const change = () => component.trackTransitionEnd({ target: track, propertyName: 'transform' } as unknown as TransitionEvent);
    expect(track.children.length).toBe(4);
    component.next(); component.next();
    expect(component.activeIndex()).toBe(0);
    expect(component.trackIndex()).toBe(3);
    change();
    expect(component.trackIndex()).toBe(1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    component.previous();
    expect(component.activeIndex()).toBe(1);
    expect(component.trackIndex()).toBe(0);
    change();
    expect(component.trackIndex()).toBe(2);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    component.previous();
    expect(component.activeIndex()).toBe(0);
    expect(component.trackIndex()).toBe(1);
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
    const buttons = Array.from(
  (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
    '.project-card.is-active .project-actions button'
  )
);
    expect(buttons.length).toBe(3);
    for (const button of buttons) {
      expect(getComputedStyle(button).position).toBe('static');
      expect(getComputedStyle(button).minHeight).toBe('46px');
      expect(button.querySelector('svg')).not.toBeNull();
      expect(getComputedStyle(button.querySelector('svg')!).display).toBe('block');
    }
    // Verify that active project actions remain keyboard-focusable.
for (const button of buttons) {
  expect(button.tabIndex).toBe(0);
  expect(button.disabled).toBeFalse();
  expect(button.closest('[inert]')).toBeNull();
}
    const focusRule = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .find((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.includes('.projects-page button:focus-visible'));
    expect(focusRule?.style.getPropertyValue('outline')).toContain('solid');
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

  it('loops both directions, synchronizes pagination, and ignores input during clone normalization', async () => {
    http.expectOne('/api/projects').flush([
      project,
      { ...project, id: 8, title: 'Project Two' },
      { ...project, id: 9, title: 'Project Three' },
    ]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const track = fixture.nativeElement.querySelector('.carousel-track') as HTMLElement;
    const change = () => component.trackTransitionEnd({ target: track, propertyName: 'transform' } as unknown as TransitionEvent);

    component.next(); component.next(); component.next();
    expect(component.activeIndex()).toBe(0);
    expect(component.trackIndex()).toBe(4);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.carousel-pagination button[aria-current="true"]')).toBeTruthy();
    change(); fixture.detectChanges();
    expect(component.trackIndex()).toBe(1);
    expect(component.trackTransitionEnabled()).toBeFalse();
    component.next();
    expect(component.activeIndex()).toBe(0);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    fixture.detectChanges();
    component.next();
    expect(component.activeIndex()).toBe(1);
    component.previous();
    expect(component.activeIndex()).toBe(0);
    component.previous();
    expect(component.activeIndex()).toBe(2);
    expect(component.trackIndex()).toBe(0);
    change(); fixture.detectChanges();
    expect(component.trackIndex()).toBe(3);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    fixture.detectChanges();
    component.previous(); component.previous();
    expect(component.activeIndex()).toBe(0);
    expect(fixture.nativeElement.querySelector('.carousel-pagination button[aria-current="true"]')?.getAttribute('aria-label')).toContain('Project');
  });

  it('keeps clones out of the keyboard tab order while preserving pointer preview actions', () => {
    http.expectOne('/api/projects').flush([
      project,
      { ...project, id: 8, title: 'Project Two' },
      { ...project, id: 9, title: 'Project Three' },
    ]);
    fixture.detectChanges();
    const clone = fixture.nativeElement.querySelector('.carousel-slide[aria-hidden="true"]');
    expect(clone).not.toBeNull();
    expect(clone.querySelectorAll('button:not([tabindex="-1"])').length).toBe(0);
    expect(clone.querySelector('.project-card-open')).not.toBeNull();
    (clone.querySelector('.project-card-open') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selected()?.id).toBe(9);
    expect(fixture.componentInstance.modal()).toBe('description');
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
