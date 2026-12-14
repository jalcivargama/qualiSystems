import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { catchError, firstValueFrom, of } from 'rxjs';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { CsrfService } from './core/csrf.service';
import { AuthService } from './pages/login/auth.service';
import { qualitasLocale } from './theme/qualitas-locale';
import { QualitasPreset } from './theme/qualitas-preset';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAppInitializer(() => {
      const auth = inject(AuthService);
      if (!auth.hasSession()) {
        return;
      }
      return firstValueFrom(
        inject(CsrfService).recoverIfNeeded().pipe(catchError(() => of(undefined))),
      );
    }),
    providePrimeNG({
      theme: {
        preset: QualitasPreset,
        options: {
          darkModeSelector: false,
        },
      },
      translation: qualitasLocale,
    }),
  ],
};
