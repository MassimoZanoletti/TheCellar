import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { CellarStats, Wine, WineInput, WineStatus, Zone } from './models';

const API = 'api/index.php';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  readonly authenticated = signal(false);

  private url(route: string): string {
    return `${API}?r=${route}`;
  }

  me(): Observable<boolean> {
    return this.http.get<{ authenticated: boolean }>(this.url('auth/me')).pipe(
      map(r => r.authenticated),
      tap(value => this.authenticated.set(value))
    );
  }

  login(password: string): Observable<unknown> {
    return this.http.post(this.url('auth/login'), { password }).pipe(tap(() => this.authenticated.set(true)));
  }

  logout(): Observable<unknown> {
    return this.http.post(this.url('auth/logout'), {}).pipe(tap(() => this.authenticated.set(false)));
  }

  stats(): Observable<CellarStats> {
    return this.http.get<CellarStats>(this.url('stats'));
  }

  wines(status: WineStatus, zone: Zone | null): Observable<Wine[]> {
    const zoneParam = zone ? `&zone=${encodeURIComponent(zone)}` : '';
    return this.http.get<Wine[]>(`${this.url('wines')}&status=${status}${zoneParam}`);
  }

  wine(id: number): Observable<Wine> {
    return this.http.get<Wine>(this.url(`wines/${id}`));
  }

  create(wine: WineInput): Observable<Wine> {
    return this.http.post<Wine>(this.url('wines'), wine);
  }

  update(id: number, wine: WineInput): Observable<Wine> {
    return this.http.post<Wine>(this.url(`wines/${id}`), wine);
  }

  duplicate(id: number, copies: number, purchase_date: string | null): Observable<{ created: number }> {
    return this.http.post<{ created: number }>(this.url(`wines/${id}/duplicate`), { copies, purchase_date });
  }

  drink(id: number, tasting_date: string): Observable<Wine> {
    return this.http.post<Wine>(this.url(`wines/${id}/drink`), { tasting_date });
  }

  restore(id: number): Observable<Wine> {
    return this.http.post<Wine>(this.url(`wines/${id}/restore`), {});
  }

  remove(id: number): Observable<unknown> {
    return this.http.post(this.url(`wines/${id}/delete`), {});
  }

  uploadPhoto(id: number, photo: Blob): Observable<Wine> {
    const body = new FormData();
    body.append('photo', photo, 'etichetta.jpg');
    return this.http.post<Wine>(this.url(`wines/${id}/photo`), body);
  }

  deletePhoto(id: number): Observable<Wine> {
    return this.http.post<Wine>(this.url(`wines/${id}/photo/delete`), {});
  }

  photoUrl(wine: Wine): string {
    return `${this.url(`wines/${wine.id}/photo`)}&v=${encodeURIComponent(wine.updated_at)}`;
  }

  errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Server non raggiungibile';
      }
      return error.error?.error ?? 'Errore del server';
    }
    return 'Errore imprevisto';
  }
}

/** Ridimensiona la foto: gli scatti del telefono sono troppo pesanti per il database. */
export async function resizePhoto(file: File, maxSide = 1280): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas non disponibile');
    }
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.7, 0.55, 0.4]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= 850_000) {
        return blob;
      }
    }
    throw new Error('Foto troppo grande');
  } finally {
    URL.revokeObjectURL(url);
  }
}
