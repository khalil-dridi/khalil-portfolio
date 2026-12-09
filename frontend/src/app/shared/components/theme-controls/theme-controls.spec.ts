import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeControls } from './theme-controls';
import { ThemeService } from '../../../core/theme/theme.service';
import { I18nService } from '../../../core/i18n/i18n.service';

describe('ThemeControls settings panel', () => {
  let fixture: ComponentFixture<ThemeControls>;
  let theme: ThemeService;
  let i18n: I18nService;

  beforeEach(async () => {
    localStorage.removeItem('portfolio-language');
    localStorage.removeItem('portfolio-theme');
    localStorage.removeItem('portfolio-accent');
    await TestBed.configureTestingModule({ imports: [ThemeControls] }).compileComponents();
    fixture = TestBed.createComponent(ThemeControls);
    theme = TestBed.inject(ThemeService);
    i18n = TestBed.inject(I18nService);
    fixture.detectChanges();
  });

  it('toggles the panel from the accessible settings button', () => {
    const trigger = fixture.nativeElement.querySelector('.settings-trigger') as HTMLButtonElement;
    expect(trigger.getAttribute('aria-label')).toBe('Ouvrir les paramètres');
    const gear = trigger.querySelector('svg') as SVGSVGElement;
    expect(gear.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(gear.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(getComputedStyle(gear).display).toBe('block');
    trigger.click(); fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    trigger.click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('keeps the selected accent marker visible beside the gear icon', () => {
    theme.setAccent('pink');
    fixture.detectChanges();
    const marker = fixture.nativeElement.querySelector('.accent-indicator') as HTMLElement;
    expect(marker).not.toBeNull();
    expect(marker.getAttribute('data-accent')).toBe('pink');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.settings-trigger')).width).toBe('44px');
  });

  it('changes language, mode, and each available accent without closing the panel', () => {
    fixture.componentInstance.open.set(true); fixture.detectChanges();
    (fixture.nativeElement.querySelector('[aria-pressed="false"]') as HTMLButtonElement).click();
    expect(i18n.language()).toBe('en');
    const dark = Array.from(fixture.nativeElement.querySelectorAll('.mode-options button'))[1] as HTMLButtonElement;
    dark.click(); expect(theme.mode()).toBe('dark');
    for (const accent of ['red', 'orange', 'green', 'blue', 'pink'] as const) {
      (fixture.nativeElement.querySelector(`.accent-option[data-accent="${accent}"]`) as HTMLButtonElement).click();
      expect(theme.accent()).toBe(accent);
    }
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(localStorage.getItem('portfolio-accent')).toBe('pink');
  });

  it('closes on Escape and outside click', () => {
    fixture.componentInstance.open.set(true); fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBeFalse();
    fixture.componentInstance.open.set(true); fixture.detectChanges();
    document.body.click(); fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBeFalse();
  });
});
