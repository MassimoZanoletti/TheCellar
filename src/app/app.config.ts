import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, LOCALE_ID, provideZoneChangeDetection } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, withHashLocation } from '@angular/router';
import { definePreset } from '@primeng/themes';
import Aura from '@primeng/themes/aura';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';

import { routes } from './app.routes';
import { apiInterceptor } from './core/auth';

registerLocaleData(localeIt);

const CellarPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{rose.50}', 100: '{rose.100}', 200: '{rose.200}', 300: '{rose.300}', 400: '{rose.400}',
      500: '{rose.500}', 600: '{rose.600}', 700: '{rose.700}', 800: '{rose.800}', 900: '{rose.900}', 950: '{rose.950}'
    }
  }
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withHashLocation()),
    provideHttpClient(withInterceptors([apiInterceptor])),
    provideAnimationsAsync(),
    MessageService,
    { provide: LOCALE_ID, useValue: 'it' },
    providePrimeNG({
      theme: {
        preset: CellarPreset,
        options: { darkModeSelector: '.app-dark' }
      }
    })
  ]
};
