import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig)
  .catch((err) => {
    console.error(err);
    const splash = document.getElementById('startup-splash');
    const message = splash?.querySelector<HTMLElement>('#startup-error-message');
    if (message) message.textContent = 'The application could not start. Check your connection and try again.';
    splash?.classList.add('is-error');
  });
