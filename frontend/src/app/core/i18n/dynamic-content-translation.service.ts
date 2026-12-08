import { inject, Injectable } from '@angular/core';
import en from '../../../../public/i18n/content.en.json';
import { I18nService } from './i18n.service';

type ContentCatalog = Record<string, Record<string, Record<string, string>>>;

@Injectable({ providedIn: 'root' })
export class DynamicContentTranslationService {
  private readonly i18n = inject(I18nService);
  private readonly english = en as ContentCatalog;

  translate(entity: string, id: string | number | null | undefined, field: string, original: string | null | undefined): string {
    if (!original) return '';
    if (this.i18n.language() === 'fr' || id === null || id === undefined) return original;
    const translated = this.english[entity]?.[String(id)]?.[field];
    return translated?.trim() ? translated : original;
  }
}
