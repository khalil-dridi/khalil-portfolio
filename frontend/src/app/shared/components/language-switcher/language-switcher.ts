import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-language-switcher',
  imports: [TranslatePipe],
  template: `<div class="language-switcher" role="group" [attr.aria-label]="'COMMON.language' | t">
    <button type="button" [class.active]="i18n.language() === 'fr'" [attr.aria-pressed]="i18n.language() === 'fr'" (click)="i18n.setLanguage('fr')">FR</button>
    <span aria-hidden="true">/</span>
    <button type="button" [class.active]="i18n.language() === 'en'" [attr.aria-pressed]="i18n.language() === 'en'" (click)="i18n.setLanguage('en')">EN</button>
  </div>`,
  styles: [`.language-switcher{display:inline-flex;align-items:center;gap:5px;padding:4px;border:1px solid var(--color-border);border-radius:999px;background:var(--color-surface);color:var(--color-text-secondary);font-size:11px;font-weight:700}.language-switcher button{min-width:32px;min-height:28px;border:0;border-radius:999px;background:transparent;color:inherit;font:inherit;cursor:pointer}.language-switcher button.active{background:var(--color-primary);color:#fff}.language-switcher button:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}`],
})
export class LanguageSwitcher { readonly i18n = inject(I18nService); }
