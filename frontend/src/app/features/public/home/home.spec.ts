import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Home } from './home';
import { PdfJsAdapter } from './pdfjs.adapter';
import { isolateTestLanguage } from '../../../../../test-support/test-language';

describe('Home', () => {
  isolateTestLanguage('fr');
  let fixture: ComponentFixture<Home>;
  let http: HttpTestingController;
  let pdfJs: jasmine.SpyObj<PdfJsAdapter>;
  const originalViewportWidth = window.innerWidth;
  const originalDevicePixelRatio = window.devicePixelRatio;

  beforeEach(async () => {
    pdfJs = jasmine.createSpyObj<PdfJsAdapter>('PdfJsAdapter', ['getDocument', 'configureWorker']);
    pdfJs.getDocument.and.callFake(() => mockPdfTask() as never);
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: PdfJsAdapter, useValue: pdfJs },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Home);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    document.body.style.overflow = '';
    fixture.nativeElement.remove();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalViewportWidth });
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: originalDevicePixelRatio });
  });

  it('loads the public hero and opens the integrated CV reader', async () => {
    expect(fixture.nativeElement.textContent).toContain('Chargement du profil');
    http.expectOne('/api/profile').flush({
      firstName: 'Ada', lastName: 'Lovelace', professionalTitle: 'Software engineer',
      biography: 'Builds thoughtful software.', email: 'ada@example.test', phone: null,
      location: 'London', profileImageUrl: '/api/profile/image', resumeUrl: 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf', cloudinaryCloudName: 'demo',
      githubUrl: 'https://github.com/ada', linkedinUrl: 'https://linkedin.com/in/ada', availability: true,
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Ada Lovelace');
    expect(text).toContain('Software engineer');
    expect(text).toContain('Disponible pour de nouvelles opportunités');
    const previewButton = fixture.nativeElement.querySelector('button.resume-preview-trigger') as HTMLButtonElement;
    expect(previewButton.textContent).toContain('Consulter le CV');
    previewButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const preview = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(preview).not.toBeNull();
    expect((preview as HTMLDialogElement).open).toBeTrue();
    expect(preview.querySelector('iframe')).toBeNull();
    expect(preview.querySelector('canvas.resume-pdf-canvas')).not.toBeNull();
    expect(fixture.componentInstance.resumeRendered()).toBeTrue();
    expect(preview.querySelector('.resume-loader')).toBeNull();
    expect(preview.querySelector('a.resume-download-link')?.getAttribute('href'))
      .toBe('https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf');
    expect(preview.querySelector('a.resume-download-link')?.textContent).toContain('Télécharger le CV');
    fixture.nativeElement.querySelector('button.resume-close').click();
    await new Promise<void>((resolve) => setTimeout(resolve, 260));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href="https://github.com/ada"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="https://linkedin.com/in/ada"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-profile-image')).not.toBeNull();
  });

  it('allows only HTTPS PDF resources from the configured Cloudinary delivery origin', () => {
    http.expectOne('/api/profile').flush({
      firstName: null, lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: null, githubUrl: null,
      linkedinUrl: null, availability: false,
    });
    const home = fixture.componentInstance;
    const accepted = 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf';
    expect(home.validatedResumeUrl(accepted, 'demo')).toBe(accepted);
    expect(home.validatedResumeUrl(
      'https://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'demo',
    )).not.toBeNull();

    for (const invalid of [
      'http://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://example.test/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com.attacker.test/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'javascript:alert(1)',
      'data:application/pdf;base64,AAAA',
      'https://user:pass@res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://user@res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://:pass@res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      `${accepted}?download=1`,
      `${accepted}#unsafe-fragment`,
      'https://res.cloudinary.com/demo/raw/upload/other-folder/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/other/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/demo/image/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/readme.txt',
      'https://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-not-a-uuid.pdf',
      'not a valid URL',
    ]) {
      expect(home.validatedResumeUrl(invalid, 'demo')).toBeNull();
    }
    expect(home.validatedResumeUrl(null, 'demo')).toBeNull();
    expect(home.validatedResumeUrl(accepted, null)).toBeNull();
    expect(home.validatedResumeUrl(accepted, '')).toBeNull();
    expect(home.validatedResumeUrl(accepted, 'demo.attacker')).toBeNull();
    expect(home.validatedResumeUrl(accepted, 'demo/attacker')).toBeNull();
  });

  it('does not expose the preview action or download link for an untrusted resume URL', () => {
    http.expectOne('/api/profile').flush({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: 'javascript:alert(1)', cloudinaryCloudName: 'demo',
      githubUrl: null, linkedinUrl: null, availability: false,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.resume-preview-trigger')).toBeNull();
    fixture.componentInstance.openResumePreview();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    expect(fixture.nativeElement.querySelector('.resume-native-open')).toBeNull();
    expect(fixture.nativeElement.querySelector('.resume-download-link')).toBeNull();
  });

  it('gracefully renders empty fields and the missing-image fallback', () => {
    http.expectOne('/api/profile').flush({
      firstName: null, lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: null, githubUrl: null,
      linkedinUrl: null, availability: false,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Non disponible actuellement');
    expect(fixture.nativeElement.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href^="https://github.com"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Aucune image de profil disponible"]')).not.toBeNull();
  });

  it('shows a friendly API error and can retry', () => {
    http.expectOne('/api/profile').flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger');

    fixture.componentInstance.loadProfile();
    http.expectOne('/api/profile').flush({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: null, githubUrl: null,
      linkedinUrl: null, availability: false,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ada');
  });

  it('restores page scrolling and focus when the preview closes with Escape', async () => {
    flushEmptyProfile();
    document.body.style.overflow = 'auto';
    fixture.componentInstance.openResumePreview();
    expect(fixture.componentInstance.resumePreviewOpen()).toBeTrue();
    expect(document.body.style.overflow).toBe('hidden');

    fixture.componentInstance.onPreviewKeydown();
    await new Promise<void>((resolve) => setTimeout(resolve, 260));

    expect(fixture.componentInstance.resumePreviewOpen()).toBeFalse();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('ignores Escape while the preview is closed', () => {
    flushEmptyProfile();
    fixture.componentInstance.onPreviewKeydown();
    expect(fixture.componentInstance.resumePreviewOpen()).toBeFalse();
  });

  it('applies and resets portrait pointer effects while respecting touch and reduced-motion settings', () => {
    flushEmptyProfile();
    const home = fixture.componentInstance;
    const target = document.createElement('div');
    spyOn(target, 'getBoundingClientRect').and.returnValue({
      left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}),
    });
    spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);

    home.onPortraitPointerMove({ pointerType: 'mouse', currentTarget: target, clientX: 75, clientY: 25 } as unknown as PointerEvent);
    expect(target.style.getPropertyValue('--pointer-x')).toBe('3deg');
    expect(target.style.getPropertyValue('--pointer-y')).toBe('3deg');
    expect(target.style.getPropertyValue('--light-x')).toBe('75%');
    expect(target.style.getPropertyValue('--light-y')).toBe('25%');

    home.resetPortraitPointer({ currentTarget: target } as unknown as PointerEvent);
    expect(target.style.getPropertyValue('--pointer-x')).toBe('');
    expect(target.style.getPropertyValue('--pointer-y')).toBe('');
    expect(target.style.getPropertyValue('--light-x')).toBe('');
    expect(target.style.getPropertyValue('--light-y')).toBe('');

    home.onPortraitPointerMove({ pointerType: 'touch', currentTarget: target, clientX: 10, clientY: 10 } as unknown as PointerEvent);
    expect(target.style.getPropertyValue('--pointer-x')).toBe('');

    (window.matchMedia as jasmine.Spy).and.returnValue({ matches: true } as MediaQueryList);
    home.onPortraitPointerMove({ pointerType: 'mouse', currentTarget: target, clientX: 10, clientY: 10 } as unknown as PointerEvent);
    expect(target.style.getPropertyValue('--pointer-x')).toBe('');
  });

  it('keeps the loader visible until the first canvas render completes', async () => {
    flushEmptyProfile();
    const home = fixture.componentInstance;
    let finishRender!: () => void;
    const renderPromise = new Promise<void>((resolve) => { finishRender = resolve; });
    const getViewport = jasmine.createSpy('getViewport').and.callFake(
      ({ scale }: { scale: number }) => ({ width: 200 * scale, height: 280 * scale }),
    );
    const pdf = {
      numPages: 2,
      getPage: jasmine.createSpy('getPage').and.resolveTo({
        getViewport,
        render: () => ({ promise: renderPromise, cancel() {} }),
      }),
      destroy: async () => undefined,
    };
    pdfJs.getDocument.and.returnValue({ promise: Promise.resolve(pdf), destroy: async () => undefined } as never);
    home.profile.set({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null, phone: null,
      location: null, profileImageUrl: null,
      resumeUrl: 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      cloudinaryCloudName: 'demo', githubUrl: null, linkedinUrl: null, availability: false,
    });
    home.openResumePreview();
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('.resume-document-frame') as HTMLElement;
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 480 });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    expect(home.resumePageCount()).toBe(2);
    expect(home.resumeLoading()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.resume-loader')).not.toBeNull();
    finishRender();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(home.resumeRendered()).toBeTrue();
    expect(home.resumeLoading()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.resume-loader')).toBeNull();
    expect(getViewport.calls.mostRecent().args[0].scale).toBeGreaterThan(2);
    await home.showResumePage(2);
    expect(home.resumePage()).toBe(2);
  });

  it('loads the PDF document and destroys it when the preview closes', async () => {
    const accepted = 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf';
    http.expectOne('/api/profile').flush({
      firstName: 'Ada', lastName: 'Lovelace', professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: accepted, cloudinaryCloudName: 'demo',
      githubUrl: null, linkedinUrl: null, availability: false,
    });
    fixture.detectChanges();
    const destroy = jasmine.createSpy('destroy').and.resolveTo();
    const pdf = {
      numPages: 1,
      getPage: jasmine.createSpy('getPage').and.resolveTo({
        getViewport: () => ({ width: 120, height: 80 }),
        render: () => ({ promise: Promise.resolve(), cancel() {} }),
      }),
      destroy,
    };
    pdfJs.getDocument.and.returnValue({ promise: Promise.resolve(pdf), destroy } as never);
    fixture.componentInstance.openResumePreview();
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('.resume-document-frame') as HTMLElement;
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 480 });
    await fixture.whenStable();
    expect(fixture.componentInstance.resumePageCount()).toBe(1);
    expect(fixture.componentInstance.resumeLoading()).toBeFalse();
    fixture.componentInstance.closeResumePreview();
    await new Promise<void>((resolve) => setTimeout(resolve, 260));
    expect(destroy).toHaveBeenCalled();
  });

  it('reports a failed PDF download, offers native fallback and recovers on retry', async () => {
    const accepted = 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf';
    http.expectOne('/api/profile').flush({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: accepted,
      cloudinaryCloudName: 'demo', githubUrl: null, linkedinUrl: null, availability: false,
    });
    fixture.detectChanges();
    const home = fixture.componentInstance;
    const bypass = spyOn(TestBed.inject(DomSanitizer), 'bypassSecurityTrustResourceUrl')
      .and.throwError('The CV preview must not bypass Angular URL sanitization');
    pdfJs.getDocument.and.callFake(() => ({
      promise: Promise.reject(new Error('network')),
      destroy: () => Promise.resolve(),
    }) as never);
    home.openResumePreview();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
    expect(home.resumeError()).toBe('HOME.resumeLoadError');
    fixture.detectChanges();
    expect(home.resumeLoading()).toBeFalse();
    expect(home.resumePageCount()).toBe(0);
    expect(fixture.nativeElement.querySelector('.resume-loader')).toBeNull();
    expect(fixture.nativeElement.querySelector('.resume-page-controls').textContent).toContain('Navigation des pages indisponible');
    const nativeLink = fixture.nativeElement.querySelector('.resume-native-open') as HTMLAnchorElement;
    expect(nativeLink).not.toBeNull();
    expect(nativeLink.getAttribute('href')).toBe(accepted);
    expect(nativeLink.target).toBe('_blank');
    expect(nativeLink.rel).toBe('noopener noreferrer');
    expect(bypass).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.resume-download-link')).not.toBeNull();
    const frame = fixture.nativeElement.querySelector('.resume-document-frame') as HTMLElement;
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 480 });
    const recoveredPdf = {
      numPages: 1,
      getPage: async () => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 140 * scale }),
        render: () => ({ promise: Promise.resolve(), cancel() {} }),
      }),
      destroy: async () => undefined,
    };
    pdfJs.getDocument.and.returnValue({ promise: Promise.resolve(recoveredPdf), destroy: async () => undefined } as never);
    (fixture.nativeElement.querySelector('.resume-retry-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(home.resumeError()).toBe('');
    expect(home.resumeRendered()).toBeTrue();
  });

  it('waits for a zero-width dialog frame to become measurable before rendering', async () => {
    flushEmptyProfile();
    const home = fixture.componentInstance;
    home.profile.set({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null, phone: null,
      location: null, profileImageUrl: null,
      resumeUrl: 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      cloudinaryCloudName: 'demo', githubUrl: null, linkedinUrl: null, availability: false,
    });
    home.openResumePreview();
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('.resume-document-frame') as HTMLElement;
    let width = 0;
    Object.defineProperty(frame, 'clientWidth', { configurable: true, get: () => width });
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
    expect(home.resumeLoading()).toBeTrue();
    expect(home.resumeError()).toBe('');
    width = 480;
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(home.resumeRendered()).toBeTrue();
    expect(home.resumeError()).toBe('');
  });

  it('uses a native PDF fallback and resets all viewer states after first-page rendering fails', async () => {
    flushEmptyProfile();
    const home = fixture.componentInstance;
    home.profile.set({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null, phone: null,
      location: null, profileImageUrl: null,
      resumeUrl: 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      cloudinaryCloudName: 'demo', githubUrl: null, linkedinUrl: null, availability: false,
    });
    pdfJs.getDocument.and.returnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getViewport: () => ({ width: 100, height: 140 }),
          render: () => ({ promise: Promise.reject(new Error('Canvas rendering failed')), cancel() {} }),
        }),
        destroy: async () => undefined,
      }),
      destroy: async () => undefined,
    } as never);
    home.openResumePreview();
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('.resume-document-frame') as HTMLElement;
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 480 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(home.resumeError()).toBe('HOME.resumeRenderError');
    expect(home.resumeLoading()).toBeFalse();
    expect(home.resumeRendered()).toBeFalse();
    expect(home.resumePageCount()).toBe(0);
    expect(fixture.nativeElement.querySelector('.resume-loader')).toBeNull();
    expect(fixture.nativeElement.querySelector('.resume-native-open')?.getAttribute('href'))
      .toBe(home.resumeDocumentUrl());
    for (const button of Array.from(fixture.nativeElement.querySelectorAll('.resume-modal-footer button')) as HTMLButtonElement[]) {
      expect(button.disabled).toBeTrue();
    }
    expect(fixture.nativeElement.querySelector('.resume-download-link')).not.toBeNull();
  });

  it('classifies a worker startup failure without exposing technical details in the UI', async () => {
    flushEmptyProfile();
    const home = fixture.componentInstance;
    home.profile.set({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null, phone: null,
      location: null, profileImageUrl: null,
      resumeUrl: 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      cloudinaryCloudName: 'demo', githubUrl: null, linkedinUrl: null, availability: false,
    });
    pdfJs.getDocument.and.returnValue({
      promise: Promise.reject(new Error('Setting up fake worker failed')),
      destroy: async () => undefined,
    } as never);
    const diagnostic = spyOn(console, 'warn');
    home.openResumePreview();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(home.resumeReader.errorKind()).toBe('worker');
    expect(home.resumeLoading()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.resume-fallback').textContent).not.toContain('fake worker');
    expect(diagnostic).toHaveBeenCalledWith(jasmine.stringMatching(/worker failure/));
  });

  it('caps high-DPI mobile canvas allocation and rerenders after viewport changes', async () => {
    flushEmptyProfile();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3 });
    const home = fixture.componentInstance;
    home.profile.set({
      firstName: 'Ada', lastName: null, professionalTitle: null, biography: null, email: null, phone: null,
      location: null, profileImageUrl: null,
      resumeUrl: 'https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      cloudinaryCloudName: 'demo', githubUrl: null, linkedinUrl: null, availability: false,
    });
    const render = jasmine.createSpy('render').and.callFake(() => ({ promise: Promise.resolve(), cancel() {} }));
    pdfJs.getDocument.and.returnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getViewport: ({ scale }: { scale: number }) => ({ width: 500 * scale, height: 12000 * scale }),
          render,
        }),
        destroy: async () => undefined,
      }),
      destroy: async () => undefined,
    } as never);
    home.openResumePreview();
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('.resume-document-frame') as HTMLElement;
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 480 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(home.resumeRendered()).toBeTrue();
    const canvas = fixture.nativeElement.querySelector('.resume-pdf-canvas') as HTMLCanvasElement;
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(3_000_000);
    const renderCount = render.calls.count();
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    expect(render.calls.count()).toBeGreaterThan(renderCount);
  });

  it('treats a missing window as reduced motion', () => {
    http.expectOne('/api/profile').flush({
      firstName: null, lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: null, githubUrl: null,
      linkedinUrl: null, availability: false,
    });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: PdfJsAdapter, useValue: pdfJs },
        { provide: DOCUMENT, useValue: documentWithView(null) },
      ],
    });
    const isolated = TestBed.createComponent(Home);
    TestBed.inject(HttpTestingController).expectOne('/api/profile').flush({
      firstName: null, lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: null, githubUrl: null,
      linkedinUrl: null, availability: false,
    });
    const target = document.createElement('div');
    isolated.componentInstance.onPortraitPointerMove({
      pointerType: 'mouse', currentTarget: target, clientX: 10, clientY: 10,
    } as unknown as PointerEvent);
    expect(target.style.getPropertyValue('--pointer-x')).toBe('');
  });

  function documentWithView(defaultView: Window | null) {
    return new Proxy(document, {
      get(target, property) {
        if (property === 'defaultView') return defaultView;
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  }

  function mockPdfTask() {
    return {
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getViewport: () => ({ width: 100, height: 100 }),
          render: () => ({ promise: Promise.resolve(), cancel() {} }),
        }),
        destroy: async () => undefined,
      }),
      destroy: async () => undefined,
    };
  }

  function flushEmptyProfile(): void {
    http.expectOne('/api/profile').flush({
      firstName: null, lastName: null, professionalTitle: null, biography: null, email: null,
      phone: null, location: null, profileImageUrl: null, resumeUrl: null, cloudinaryCloudName: null,
      githubUrl: null, linkedinUrl: null, availability: false,
    });
    fixture.detectChanges();
  }
});
