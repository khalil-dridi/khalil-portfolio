import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService } from './i18n.service';
import { DynamicContentTranslationService } from './dynamic-content-translation.service';

@Pipe({ name: 't', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(key: string, fallback?: string): string { return this.i18n.translate(key, fallback); }
}

@Pipe({ name: 'contentT', standalone: true, pure: false })
export class ContentTranslatePipe implements PipeTransform {
  private readonly content = inject(DynamicContentTranslationService);
  transform(original: string | null | undefined, entity: string, id: string | number | null | undefined, field: string): string {
    return this.content.translate(entity, id, field, original);
  }
}
