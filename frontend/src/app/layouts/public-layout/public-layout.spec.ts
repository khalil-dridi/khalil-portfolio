import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ThemeService } from '../../core/theme/theme.service';

import { PublicLayout } from './public-layout';
import { isolateTestLanguage } from '../../../../test-support/test-language';

describe('PublicLayout', () => {
  isolateTestLanguage('en');
  let component: PublicLayout;
  let fixture: ComponentFixture<PublicLayout>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PublicLayout],
      providers: [provideRouter([]), ThemeService],
    })
    .compileComponents();

    fixture = TestBed.createComponent(PublicLayout);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('labels the existing career route Skills in public navigation', () => {
    const link = fixture.nativeElement.querySelector('.app-nav-link[href="/career"]') as HTMLAnchorElement;
    expect(link).toBeTruthy();
    expect(link.textContent).toContain('Skills');
    expect(link.textContent).not.toContain('Career');
  });

  it('closes the navigation menu after a route selection', () => {
    component.menuOpen = true;
    component.closeMenu();
    expect(component.menuOpen).toBeFalse();
    expect(component.year).toBe(new Date().getFullYear());
  });

  it('renders explicit SVG menu and close icons for mobile navigation', () => {
    const trigger = fixture.nativeElement.querySelector('.menu-toggle') as HTMLButtonElement;
    expect(trigger.querySelector('svg path')?.getAttribute('d')).toContain('M4 6');
    component.menuOpen = true;
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.querySelector('svg path')?.getAttribute('d')).toContain('m6 6');
    expect(getComputedStyle(trigger.querySelector('svg') as SVGSVGElement).display).toBe('block');
  });
});
