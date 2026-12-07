import { DOCUMENT } from '@angular/common';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { StartupSplashService } from './startup-splash.service';

describe('StartupSplashService', () => {
  let events: Subject<unknown>;
  let splash: HTMLElement;

  beforeEach(() => {
    events = new Subject();
    splash = document.createElement('div');
    splash.id = 'startup-splash';
    splash.innerHTML = '<span id="startup-message"></span><span id="startup-error-message"></span>';
    document.body.append(splash);
    TestBed.configureTestingModule({
      providers: [
        StartupSplashService,
        { provide: Router, useValue: { events } },
      ],
    });
  });

  afterEach(() => {
    events.complete();
    splash.remove();
    TestBed.resetTestingModule();
  });

  it('waits for the home profile result after initial navigation', fakeAsync(() => {
    const startup = TestBed.inject(StartupSplashService);
    events.next(new NavigationEnd(1, '/', '/'));
    tick(700);
    expect(splash.isConnected).toBeTrue();

    startup.homeProfileSettled();
    tick(100);
    expect(splash.classList).toContain('is-leaving');
    tick(600);
    expect(splash.isConnected).toBeFalse();
  }));

  it('releases the splash after a non-home initial route', fakeAsync(() => {
    TestBed.inject(StartupSplashService);
    events.next(new NavigationEnd(1, '/about', '/about'));
    tick(600);
    expect(splash.isConnected).toBeFalse();
  }));

  it('offers recovery when startup exceeds the safety timeout', fakeAsync(() => {
    TestBed.inject(StartupSplashService);
    tick(20_000);
    expect(splash.classList).toContain('is-error');
    expect(splash.querySelector('#startup-error-message')?.textContent).toContain('longer than expected');
  }));
});
