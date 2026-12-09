import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Career } from './career';
import { isolateTestLanguage } from '../../../../../test-support/test-language';

describe('Career', () => {
  isolateTestLanguage('en');
  let fixture: ComponentFixture<Career>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Career], providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Career);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  it('loads skills directly and excludes public Experience and Education content', () => {
    const request = http.expectOne('/api/career');
    expect(request.request.method).toBe('GET');
    request.flush({
      skills: [
        { id: 1, name: 'Spring Boot', category: 'Backend', level: 'Advanced', icon: 'spring', url: 'https://spring.io' },
        { id: 2, name: 'Docker', category: 'Other', level: 'Intermediate', icon: 'docker', url: null },
        { id: 3, name: 'TypeScript', category: 'Frontend', level: 'Advanced', icon: 'typescript', url: null },
      ],
      experiences: [{ id: 2, position: 'Engineer', company: 'Example' }],
      education: [{ id: 3, institution: 'ENIT', degree: 'Engineering Degree' }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#skills-title')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.career-tabs')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Spring Boot');
    expect(fixture.nativeElement.textContent).toContain('Backend');
    expect(fixture.nativeElement.textContent).toContain('Other');
    expect(fixture.nativeElement.textContent).toContain('Frontend');
    expect(fixture.nativeElement.textContent).not.toContain('Experience');
    expect(fixture.nativeElement.textContent).not.toContain('Education');
    expect(fixture.nativeElement.textContent).not.toContain('Engineer');
    expect(fixture.nativeElement.textContent).not.toContain('ENIT');
    expect(fixture.nativeElement.querySelectorAll('.technology-card').length).toBe(3);
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.technology-link');
    expect(link.href).toBe('https://spring.io/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    http.expectNone('/api/career');
  });

  it('shows the empty Skills state when the API has no skills', () => {
    http.expectOne('/api/career').flush({ skills: [], experiences: [], education: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('There are no skills to display yet.');
    expect(fixture.nativeElement.querySelectorAll('.technology-card').length).toBe(0);
  });

  it('displays an error and retries the existing aggregate endpoint', () => {
    http.expectOne('/api/career').flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    fixture.nativeElement.querySelector('.career-error button').click();
    fixture.detectChanges();
    http.expectOne('/api/career').flush({ skills: [], experiences: [], education: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('There are no skills to display yet.');
  });
});
