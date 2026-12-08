import { Component } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeControls } from '../../shared/components/theme-controls/theme-controls';
import { LanguageSwitcher } from '../../shared/components/language-switcher/language-switcher';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ThemeControls, LanguageSwitcher, TranslatePipe],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayout {
  readonly year = new Date().getFullYear();
  menuOpen = false;

  constructor(readonly auth: AuthService, private readonly router: Router) {}

  get pageTitle(): string {
    const path = this.router.url.split('?')[0].replace(/\/$/, '');
    const titles: Record<string, string> = {
      '/admin/profile': 'Profile',
      '/admin/projects': 'Projects',
      '/admin/career': 'Career',
    };
    return titles[path] ?? 'Administration';
  }

  get pageTitleKey(): string {
    const path = this.router.url.split('?')[0].replace(/\/$/, '');
    const titles: Record<string, string> = { '/admin/profile': 'ADMIN.profile', '/admin/projects': 'ADMIN.projects', '/admin/career': 'ADMIN.career' };
    return titles[path] ?? 'NAV.admin';
  }

  closeMenu(): void {
    this.menuOpen = false;
  }

  logout(): void {
    this.auth.logout().subscribe({ error: () => undefined });
  }
}
