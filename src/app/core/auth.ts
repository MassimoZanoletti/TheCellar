import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, tap, throwError } from 'rxjs';
import { ApiService } from './api.service';

export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const api = inject(ApiService);
  const withHeader = request.clone({ setHeaders: { 'X-Requested-With': 'TheCellar' } });
  return next(withHeader).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && !request.url.includes('auth/login')) {
        api.authenticated.set(false);
        router.navigateByUrl('/login');
      }
      return throwError(() => error);
    })
  );
};

export const authGuard: CanActivateFn = () => {
  const api = inject(ApiService);
  const router = inject(Router);
  if (api.authenticated()) {
    return true;
  }
  return api.me().pipe(
    tap(ok => { if (!ok) { api.authenticated.set(false); } }),
    map(ok => ok || router.parseUrl('/login')),
    catchError(() => of(router.parseUrl('/login')))
  );
};
