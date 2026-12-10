import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, finalize, map, of, shareReplay } from 'rxjs';
import { environment } from '../../environments/environment';

const CSRF_COOKIE = 'XSRF-TOKEN';

@Injectable({ providedIn: 'root' })
export class CsrfService {
  private readonly http = inject(HttpClient);
  private readonly csrfUrl = `${environment.apiUrl}/csrf`;
  private pending: Observable<void> | null = null;

  /** Obtiene un token fresco antes del login y espera a que la cookie quede disponible. */
  prepareLogin(): Observable<void> {
    return this.fetchToken();
  }

  /** Recupera el token CSRF cuando hay sesión y la cookie no está disponible. */
  recoverIfNeeded(): Observable<void> {
    if (this.hasReadableCookie()) {
      return of(undefined);
    }
    return this.fetchToken();
  }

  private fetchToken(): Observable<void> {
    if (this.pending) {
      return this.pending;
    }

    this.pending = this.http.get(this.csrfUrl).pipe(
      map(() => {
        if (!this.hasReadableCookie()) {
          throw new HttpErrorResponse({
            status: 0,
            statusText: 'CSRF cookie unavailable',
            url: this.csrfUrl,
          });
        }
      }),
      finalize(() => {
        this.pending = null;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    return this.pending;
  }

  private hasReadableCookie(): boolean {
    return document.cookie.split(';').some((part) => {
      const cookie = part.trim();
      return cookie.startsWith(`${CSRF_COOKIE}=`) && cookie.length > CSRF_COOKIE.length + 1;
    });
  }
}
