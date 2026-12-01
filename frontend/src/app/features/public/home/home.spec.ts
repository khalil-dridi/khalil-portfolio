import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('loads and renders the dynamic public hero, CV and social links', () => {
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
    expect(previewButton.textContent).toContain('Inspecter le CV');
    previewButton.click();
    fixture.detectChanges();

    const preview = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(preview).not.toBeNull();
    expect(preview.querySelector('iframe[title="Aperçu du CV"]')?.getAttribute('src'))
      .toBe('https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf#navpanes=0&pagemode=none&view=FitH');
    expect(preview.querySelector('a.resume-download-link')?.getAttribute('href'))
      .toBe('https://res.cloudinary.com/demo/raw/upload/v123/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf');
    expect(preview.querySelector('a.resume-download-link')?.textContent).toContain('Télécharger le CV');
    fixture.nativeElement.querySelector('button.resume-close').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href="https://github.com/ada"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="https://linkedin.com/in/ada"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-profile-image img')?.getAttribute('src')).toMatch(/^\/api\/profile\/image\?v=/);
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
    expect(home.trustedResumeUrl(accepted, 'demo')).not.toBeNull();
    expect(home.resumeViewerUrl(accepted, 'demo')).toContain('#navpanes=0');

    for (const invalid of [
      'http://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://example.test/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com.attacker.test/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'javascript:alert(1)',
      'data:application/pdf;base64,AAAA',
      'https://user:pass@res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/demo/raw/upload/other-folder/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/other/raw/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/demo/image/upload/khalil-portfolio/profile/cv/cv-123e4567-e89b-12d3-a456-426614174000.pdf',
      'https://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/readme.txt',
      'https://res.cloudinary.com/demo/raw/upload/khalil-portfolio/profile/cv/cv-not-a-uuid.pdf',
      'not a valid URL',
    ]) {
      expect(home.validatedResumeUrl(invalid, 'demo')).toBeNull();
      expect(home.trustedResumeUrl(invalid, 'demo')).toBeNull();
      expect(home.resumeViewerUrl(invalid, 'demo')).toBeNull();
    }
    expect(home.validatedResumeUrl(null, 'demo')).toBeNull();
    expect(home.validatedResumeUrl(accepted, null)).toBeNull();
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
});
