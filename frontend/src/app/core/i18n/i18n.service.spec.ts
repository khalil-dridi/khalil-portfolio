import { TestBed } from '@angular/core/testing';
import { DynamicContentTranslationService } from './dynamic-content-translation.service';
import { I18nService } from './i18n.service';

describe('I18nService', () => {
  let service: I18nService;
  let previousPreference: string | null;
  let previousDocumentLanguage: string;

  beforeEach(() => {
    previousPreference = localStorage.getItem('portfolio-language');
    previousDocumentLanguage = document.documentElement.lang;
    localStorage.removeItem('portfolio-language');
    TestBed.configureTestingModule({});
    service = TestBed.inject(I18nService);
  });

  afterEach(() => {
    if (previousPreference === null) localStorage.removeItem('portfolio-language');
    else localStorage.setItem('portfolio-language', previousPreference);
    document.documentElement.lang = previousDocumentLanguage;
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

    service.setLanguage('fr');
    expect(service.language()).toBe('fr');
    expect(service.locale()).toBe('fr-FR');
    expect(localStorage.getItem('portfolio-language')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(service.translate('NAV.home')).toBe('Accueil');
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
  let previousPreference: string | null;
  let previousDocumentLanguage: string;

  beforeEach(() => {
    previousPreference = localStorage.getItem('portfolio-language');
    previousDocumentLanguage = document.documentElement.lang;
    localStorage.removeItem('portfolio-language');
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18nService);
    content = TestBed.inject(DynamicContentTranslationService);
  });

  afterEach(() => {
    if (previousPreference === null) localStorage.removeItem('portfolio-language');
    else localStorage.setItem('portfolio-language', previousPreference);
    document.documentElement.lang = previousDocumentLanguage;
  });

  it('uses project IDs for English lookup and falls back to original API copy when unmapped', () => {
    const original = 'Description from the database';
    expect(content.translate('PROJECTS', 987654, 'description', original)).toBe(original);
    i18n.setLanguage('en');
    expect(content.translate('PROJECTS', 987654, 'description', original)).toBe(original);
    expect(content.translate('PROJECTS', '987654', 'title', 'Project from the API')).toBe('Project from the API');
    expect(content.translate('PROJECTS', null, 'description', original)).toBe(original);
    expect(content.translate('PROJECTS', 987654, 'description', '')).toBe('');
  });
});
