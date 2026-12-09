import { DOCUMENT, registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { computed, inject, Injectable, signal } from '@angular/core';
import fr from '../../../../public/i18n/fr.json';
import en from '../../../../public/i18n/en.json';

registerLocaleData(localeFr, 'fr-FR');

export type Language = 'fr' | 'en';
type Catalog = Record<string, unknown>;

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  private readonly catalogs: Record<Language, Catalog> = { fr, en };
  readonly language = signal<Language>(this.readInitialLanguage());
  readonly locale = computed(() => this.language() === 'fr' ? 'fr-FR' : 'en-US');

  constructor() { this.updateDocumentLanguage(this.language()); }

  setLanguage(language: Language): void {
    if (language !== 'fr' && language !== 'en') return;
    this.language.set(language);
    try { this.document.defaultView?.localStorage.setItem('portfolio-language', language); } catch { /* Storage may be unavailable in private browsing. */ }
    this.updateDocumentLanguage(language);
  }

  toggleLanguage(): void { this.setLanguage(this.language() === 'fr' ? 'en' : 'fr'); }

  translate(key: string, fallback = key): string {
    const catalog = this.catalogs[this.language()];
    const text = this.resolve(catalog, `TEXT.${key}`);
    const value = typeof text === 'string' ? text : this.resolve(catalog, key);
    return typeof value === 'string' && value.length > 0 ? value : fallback;
  }

  private readInitialLanguage(): Language {
    try { return this.document.defaultView?.localStorage.getItem('portfolio-language') === 'en' ? 'en' : 'fr'; }
    catch { return 'fr'; }
  }

  private updateDocumentLanguage(language: Language): void { this.document.documentElement.lang = language; }

  private resolve(catalog: Catalog, path: string): unknown {
    return path.split('.').reduce<unknown>((value, part) => value && typeof value === 'object' ? (value as Catalog)[part] : undefined, catalog);
  }
}
