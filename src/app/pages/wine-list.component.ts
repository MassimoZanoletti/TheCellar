import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';
import { ApiService } from '../core/api.service';
import { Wine, WineStatus, Zone, ZONES, zoneLabel } from '../core/models';

const collator = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });
const zoneOrder = ZONES.map(zone => zone.id);

/** Confronta due testi mettendo in fondo i valori vuoti. */
function compareText(a: string | null, b: string | null): number {
  const left = a?.trim() ?? '';
  const right = b?.trim() ?? '';
  if (!left || !right) {
    return Number(!left) - Number(!right);
  }
  return collator.compare(left, right);
}

/** Ordinamento predefinito: tipologia (come nella rastrelliera), nome denominazione, annata, produttore. */
function compareWines(a: Wine, b: Wine): number {
  return zoneOrder.indexOf(a.zone) - zoneOrder.indexOf(b.zone)
    || compareText(a.denomination_name, b.denomination_name)
    || compareText(a.vintage, b.vintage)
    || compareText(a.producer, b.producer)
    || compareText(a.name, b.name)
    || a.id - b.id;
}

/** Vini bevuti: prima gli ultimi assaggiati, a parità di data l'ordine predefinito. */
function compareDrunkWines(a: Wine, b: Wine): number {
  return (b.tasting_date ?? '').localeCompare(a.tasting_date ?? '') || compareWines(a, b);
}

@Component({
  selector: 'app-wine-list',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe],
  template: `
    <div class="page">
      <h1>{{ status === 'cellar' ? 'Cantina' : 'Vini bevuti' }} <small>{{ label() }} · {{ filtered().length }}</small></h1>

      <nav class="chips" aria-label="Filtra per zona">
        <a [routerLink]="[base]" [class.active]="!zone()">Tutti</a>
        @for (z of zones; track z.id) {
          <a [routerLink]="[base, z.id]" [class.active]="zone() === z.id">{{ z.label }}</a>
        }
      </nav>

      <label class="search">
        <i class="pi pi-search"></i>
        <input type="search" placeholder="Cerca produttore, vino, vitigno…" aria-label="Cerca" [ngModel]="query()" (ngModelChange)="query.set($event)" />
      </label>

      @if (loading()) {
        <p class="empty">Caricamento…</p>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      } @else {
        <ul class="wine-list">
          @for (wine of filtered(); track wine.id) {
            <li>
              <a [routerLink]="['/vino', wine.id]" class="wine-card">
                @if (wine.has_photo) {
                  <img [src]="api.photoUrl(wine)" alt="" loading="lazy" />
                } @else {
                  <span class="wine-thumb" [class]="'zone-' + wine.zone"><i class="pi pi-image"></i></span>
                }
                <span class="wine-text">
                  <strong class="wine-title">
                    <span [class]="'wine-dot zone-' + wine.zone" role="img" [attr.aria-label]="zoneName(wine.zone)" [title]="zoneName(wine.zone)"></span>
                    <span class="wine-name">{{ wine.name }}</span>
                    @if (wine.specifications.includes('orange')) { <em class="wine-tag">orange</em> }
                  </strong>
                  <span>{{ wine.producer }}</span>
                  <small>
                    {{ wine.vintage || 's.a.' }}@if (wine.alcohol !== null) { · {{ wine.alcohol | number: '1.0-2' }}% vol }@if (wine.denomination || wine.denomination_name) { · {{ wine.denomination }} {{ wine.denomination_name }} }
                    @if (wine.tasting_date) { · bevuto il {{ wine.tasting_date | date: 'dd/MM/yyyy' }} }
                  </small>
                </span>
                <i class="pi pi-angle-right"></i>
              </a>
            </li>
          } @empty {
            <li class="empty">Nessuna bottiglia trovata.</li>
          }
        </ul>
      }
    </div>
  `
})
export class WineListComponent {
  readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  readonly zones = ZONES;
  readonly zoneName = zoneLabel;
  readonly status = this.route.snapshot.data['status'] as WineStatus;
  readonly base = this.status === 'cellar' ? '/cantina' : '/bevuti';
  readonly zone = signal<Zone | null>(null);
  readonly wines = signal<Wine[]>([]);
  readonly query = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly label = computed(() => zoneLabel(this.zone()));
  readonly filtered = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('it');
    if (!q) {
      return this.wines();
    }
    return this.wines().filter(w =>
      [w.name, w.producer, w.vintage, w.denomination, w.denomination_name, w.grapes, w.awards, w.notes, w.specifications.join(' ')]
        .some(value => value?.toLocaleLowerCase('it').includes(q)));
  });

  constructor() {
    this.route.paramMap.pipe(
      tap(params => {
        this.zone.set(params.get('zone') as Zone | null);
        this.loading.set(true);
        this.error.set('');
      }),
      switchMap(() => this.api.wines(this.status, this.zone()).pipe(
        catchError(e => {
          this.error.set(this.api.errorMessage(e));
          return of([] as Wine[]);
        })
      )),
      takeUntilDestroyed()
    ).subscribe(wines => {
      this.wines.set([...wines].sort(this.status === 'drunk' ? compareDrunkWines : compareWines));
      this.loading.set(false);
    });
  }
}
