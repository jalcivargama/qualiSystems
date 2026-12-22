import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { decrypt } from '../config/crypto';
import { AuthService } from '../pages/login/auth.service';
import { ToastService } from './toast.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const toastService = inject(ToastService);
  const encryptedToken = sessionStorage.getItem('TOKEN');
  const decryptedToken = encryptedToken ? decrypt(encryptedToken) : null;

  const authRequest = decryptedToken
    ? request.clone({
        setHeaders: {
          Authorization: `Bearer ${decryptedToken}`,
        },
      })
    : request;

  return next(authRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      const isLoginRequest = request.url.includes('/login');
      if (!isLoginRequest && error.status === 401) {
        authService.signOut();
      } else if (error.status === 403) {
        toastService.warning('No tienes autorización para esta operación.');
      }
      return throwError(() => error);
    }),
  );
};
