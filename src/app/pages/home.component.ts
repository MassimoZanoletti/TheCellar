import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { CellarStats, Zone, ZONES } from '../core/models';

/** Posizione verticale dei ripiani in cantina.png (1024x1024 px). */
const SHELVES: Record<Zone, { top: number; bottom: number }> = {
  rossi: { top: 128, bottom: 296 },
  rosa: { top: 306, bottom: 478 },
  bianchi: { top: 484, bottom: 642 },
  spumanti: { top: 660, bottom: 820 },
  passiti: { top: 840, bottom: 1000 }
};
const IMAGE_SIZE = 1024;
const SHELF_LEFT = 298;
const SHELF_RIGHT = 712;

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <section class="rack" aria-label="Rastrelliera della cantina">
      <div class="rack-image">
        <img src="assets/cantina.png" width="1024" height="1024" alt="" />
        @for (zone of zones; track zone.id) {
          <a class="rack-zone" [routerLink]="['/cantina', zone.id]"
             [style.left.%]="left" [style.width.%]="width"
             [style.top.%]="percent(shelves[zone.id].top)"
             [style.height.%]="percent(shelves[zone.id].bottom - shelves[zone.id].top)"
             [attr.aria-label]="zone.label + ': ' + count(zone.id) + ' bottiglie'">
            <span class="plaque">
              <span class="plaque-name">{{ zone.label }}</span>
              <span class="plaque-count">{{ stats() ? count(zone.id) : '–' }}</span>
            </span>
          </a>
        }
      </div>
    </section>
    @if (error()) { <p class="error center" role="alert">{{ error() }}</p> }
    @if (stats(); as s) {
      <a class="rack-total" routerLink="/cantina">{{ s.total }} {{ s.total === 1 ? 'bottiglia' : 'bottiglie' }} in cantina <i class="pi pi-angle-right"></i></a>
    }
  `
})
export class HomeComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly zones = ZONES;
  readonly shelves = SHELVES;
  readonly left = this.percent(SHELF_LEFT);
  readonly width = this.percent(SHELF_RIGHT - SHELF_LEFT);
  readonly stats = signal<CellarStats | null>(null);
  readonly error = signal('');

  ngOnInit(): void {
    this.api.stats().subscribe({
      next: s => this.stats.set(s),
      error: e => this.error.set(this.api.errorMessage(e))
    });
  }

  count(zone: Zone): number {
    return this.stats()?.zones[zone] ?? 0;
  }

  percent(pixels: number): number {
    return (pixels / IMAGE_SIZE) * 100;
  }
}
