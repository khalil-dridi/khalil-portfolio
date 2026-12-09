import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem('portfolio-theme');
    localStorage.removeItem('portfolio-accent');
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-accent');
    TestBed.configureTestingModule({ providers: [ThemeService] });
  });

  it('defaults to dark mode for first-time visitors and switches to light mode', () => {
    const theme = TestBed.inject(ThemeService);
    expect(theme.mode()).toBe('dark');
    expect(theme.accent()).toBe('red');
    theme.toggleMode();
    expect(theme.mode()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('applies and persists the selected accent', () => {
    const theme = TestBed.inject(ThemeService);
    theme.setAccent('blue');
    expect(document.documentElement.dataset['accent']).toBe('blue');
    expect(localStorage.getItem('portfolio-accent')).toBe('blue');
  });

  it('restores saved preferences after service recreation', () => {
    localStorage.setItem('portfolio-theme', 'dark');
    localStorage.setItem('portfolio-accent', 'green');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [ThemeService] });
    const theme = TestBed.inject(ThemeService);
    expect(theme.mode()).toBe('dark');
    expect(theme.accent()).toBe('green');
  });

  it('restores a saved light preference', () => {
    localStorage.setItem('portfolio-theme', 'light');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [ThemeService] });
    expect(TestBed.inject(ThemeService).mode()).toBe('light');
  });
});
