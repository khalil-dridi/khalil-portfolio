import { DOCUMENT } from '@angular/common';
import { Injectable, NgZone, inject } from '@angular/core';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Coordinates the first usable route with the pre-Angular splash in index.html. */
@Injectable({ providedIn: 'root' })
export class StartupSplashService {
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly splash = this.document.getElementById('startup-splash');
  private initialNavigationReady = false;
  private initialProfileSettled = false;
  private initialRouteNeedsProfile = false;
  private finished = false;
  private readonly safetyTimer: number;

  constructor() {
    this.safetyTimer = this.zone.runOutsideAngular(() => setTimeout(() => this.showRecovery(), 20_000));
    this.router.events.pipe(
      filter((event): event is NavigationEnd | NavigationError => event instanceof NavigationEnd || event instanceof NavigationError),
    ).subscribe((event) => {
      if (this.finished || this.initialNavigationReady) return;
      if (event instanceof NavigationError) {
        this.showRecovery();
        return;
      }
      this.initialNavigationReady = true;
      this.initialRouteNeedsProfile = event.urlAfterRedirects === '/' || event.urlAfterRedirects === '';
      this.setMessage(this.initialRouteNeedsProfile ? 'Loading portfolio data...' : 'Preparing your experience...');
      this.finishWhenReady();
    });
  }

  /** Call after the home profile request succeeds or its in-page error state is ready. */
  homeProfileSettled(): void {
    this.initialProfileSettled = true;
    this.setMessage('Preparing your experience...');
    this.finishWhenReady();
  }

  /** Called when Angular bootstrap itself fails. */
  showBootstrapError(): void {
    this.showRecovery('The application could not start. Check your connection and try again.');
  }

  private finishWhenReady(): void {
    if (!this.initialNavigationReady || (this.initialRouteNeedsProfile && !this.initialProfileSettled)) return;
    this.finished = true;
    clearTimeout(this.safetyTimer);
    this.splash?.classList.add('is-leaving');
    this.zone.runOutsideAngular(() => setTimeout(() => this.splash?.remove(), 600));
  }

  private showRecovery(message = 'Startup is taking longer than expected. You can retry the page.'): void {
    if (this.finished || !this.splash) return;
    const error = this.splash.querySelector<HTMLElement>('#startup-error-message');
    if (error) error.textContent = message;
    this.splash.classList.add('is-error');
    clearTimeout(this.safetyTimer);
  }

  private setMessage(message: string): void {
    const status = this.splash?.querySelector<HTMLElement>('#startup-message');
    if (status) status.textContent = message;
  }
}
