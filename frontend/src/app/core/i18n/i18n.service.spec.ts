import { TestBed } from '@angular/core/testing';
import { DynamicContentTranslationService } from './dynamic-content-translation.service';
import { I18nService } from './i18n.service';

describe('I18nService', () => {
  let service: I18nService;

  beforeEach(() => {
    localStorage.removeItem('portfolio-language');
    TestBed.configureTestingModule({});
    service = TestBed.inject(I18nService);
  });

  it('defaults to French and updates the document language', () => {
    expect(service.language()).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('persists a language change and updates translations without reloading', () => {
    service.setLanguage('en');

    expect(service.language()).toBe('en');
    expect(service.locale()).toBe('en-US');
    expect(localStorage.getItem('portfolio-language')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(service.translate('NAV.home')).toBe('Home');
  });

  it('uses French for an unsupported stored language', () => {
    localStorage.setItem('portfolio-language', 'de');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});

    expect(TestBed.inject(I18nService).language()).toBe('fr');
  });
});

describe('DynamicContentTranslationService', () => {
  let i18n: I18nService;
  let content: DynamicContentTranslationService;

  beforeEach(() => {
    localStorage.removeItem('portfolio-language');
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18nService);
    content = TestBed.inject(DynamicContentTranslationService);
  });

  it('keeps the database value in French and falls back when no English mapping exists', () => {
    const original = 'Description from the database';
    expect(content.translate('projects', 987654, 'description', original)).toBe(original);
    i18n.setLanguage('en');
    expect(content.translate('projects', 987654, 'description', original)).toBe(original);
  });
});
