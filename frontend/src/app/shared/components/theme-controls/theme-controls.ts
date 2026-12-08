import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { ThemeAccent, ThemeService } from '../../../core/theme/theme.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-theme-controls',
  templateUrl: './theme-controls.html',
  styleUrl: './theme-controls.scss',
  imports: [TranslatePipe],
})
export class ThemeControls {
  readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);
  readonly open = signal(false);
  readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  readonly accents: { id: ThemeAccent; label: string }[] = [
    { id: 'red', label: 'red' },
    { id: 'orange', label: 'orange' },
    { id: 'green', label: 'green' },
    { id: 'blue', label: 'blue' },
    { id: 'pink', label: 'pink' },
  ];

  toggle(): void { this.open.update(value => !value); }
  close(restoreFocus = true): void {
    if (!this.open()) return;
    this.open.set(false);
    if (restoreFocus) queueMicrotask(() => this.trigger()?.nativeElement.focus());
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (this.open() && target && !this.panel()?.nativeElement.contains(target) && !this.trigger()?.nativeElement.contains(target)) this.close(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }
}
