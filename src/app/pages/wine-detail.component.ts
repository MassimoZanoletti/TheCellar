import { DatePipe, DecimalPipe, Location } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ApiService } from '../core/api.service';
import { specificationLabel, today, Wine, zoneLabel } from '../core/models';

@Component({
  selector: 'app-wine-detail',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe, ButtonModule, DialogModule],
  template: `
    <div class="page">
      <button type="button" class="back" (click)="location.back()"><i class="pi pi-angle-left"></i> Indietro</button>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (wine(); as w) {
        @if (w.has_photo) { <img class="label-photo" [src]="api.photoUrl(w)" [alt]="'Etichetta di ' + w.name" /> }
        <span class="badge" [class]="'zone-' + w.zone">{{ zoneName(w.zone) }}</span>
        @if (w.tasting_date) { <span class="badge drunk">Bevuto</span> }
        <h1>{{ w.name }}</h1>
        <p class="producer">{{ w.producer }}</p>

        <div class="actions">
          @if (w.tasting_date) {
            <p-button label="Rimetti in cantina" icon="pi pi-undo" severity="secondary" [disabled]="busy()" (onClick)="restore(w)" />
          } @else {
            <p-button label="Assaggiato" icon="pi pi-check" [disabled]="busy()" (onClick)="openDrink()" />
          }
          <a class="p-button p-button-secondary p-button-outlined link-btn" [routerLink]="['/vino', w.id, 'modifica']"><i class="pi pi-pencil"></i> Modifica</a>
          <p-button label="Duplica" icon="pi pi-copy" severity="secondary" [outlined]="true" [disabled]="busy()" (onClick)="openDuplicate(w)" />
        </div>

        <dl class="facts">
          <div><dt>Tipologia</dt><dd class="cap">{{ w.type }}</dd></div>
          <div><dt>Categoria</dt><dd class="cap">{{ w.category }}</dd></div>
          <div><dt>Denominazione</dt><dd>{{ w.denomination || '—' }}</dd></div>
          <div><dt>Nome denominazione</dt><dd>{{ w.denomination_name || '—' }}</dd></div>
          <div><dt>Annata</dt><dd>{{ w.vintage || '—' }}</dd></div>
          <div><dt>Gradazione</dt><dd>{{ w.alcohol !== null ? (w.alcohol | number: '1.0-2') + '% vol' : '—' }}</dd></div>
          <div class="wide"><dt>Specifiche</dt><dd class="cap">{{ specificationsText(w) }}</dd></div>
          <div><dt>Data acquisto</dt><dd>{{ w.purchase_date ? (w.purchase_date | date: 'dd/MM/yyyy') : '—' }}</dd></div>
          <div><dt>Data assaggio</dt><dd>{{ w.tasting_date ? (w.tasting_date | date: 'dd/MM/yyyy') : '—' }}</dd></div>
          <div class="wide"><dt>Vitigni</dt><dd>{{ w.grapes || '—' }}</dd></div>
          <div class="wide"><dt>Premi</dt><dd>{{ w.awards || '—' }}</dd></div>
          <div class="wide"><dt>Note</dt><dd>{{ w.notes || '—' }}</dd></div>
        </dl>

        <button type="button" class="danger-link" (click)="deleteOpen = true"><i class="pi pi-trash"></i> Elimina definitivamente</button>

        <p-dialog header="Vino assaggiato" [(visible)]="drinkOpen" [modal]="true" [style]="{ width: 'min(92vw, 380px)' }">
          <label class="field"><span>Data assaggio</span><input type="date" name="drinkDate" [max]="maxDate" [(ngModel)]="drinkDate" /></label>
          <p class="hint">La bottiglia esce dalla cantina e resta nell'archivio dei vini bevuti.</p>
          <ng-template #footer>
            <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="drinkOpen = false" />
            <p-button label="Conferma" icon="pi pi-check" [disabled]="!drinkDate || busy()" (onClick)="drink(w)" />
          </ng-template>
        </p-dialog>

        <p-dialog header="Duplica vino" [(visible)]="duplicateOpen" [modal]="true" [style]="{ width: 'min(92vw, 380px)' }">
          <label class="field"><span>Bottiglie da aggiungere</span><input type="number" name="duplicateCopies" inputmode="numeric" min="1" [max]="maxCopies" step="1" [(ngModel)]="duplicateCopies" /></label>
          <label class="field"><span>Data acquisto</span><input type="date" name="duplicatePurchaseDate" [(ngModel)]="duplicatePurchaseDate" /></label>
          <p class="hint">Le copie vanno in cantina con gli stessi dati e la stessa foto.</p>
          <ng-template #footer>
            <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="duplicateOpen = false" />
            <p-button label="Duplica" icon="pi pi-copy" [disabled]="!validCopies() || busy()" (onClick)="duplicate(w)" />
          </ng-template>
        </p-dialog>

        <p-dialog header="Eliminare il vino?" [(visible)]="deleteOpen" [modal]="true" [style]="{ width: 'min(92vw, 380px)' }">
          <p>«{{ w.name }}» verrà cancellato anche dall'archivio. L'operazione non è reversibile.</p>
          <ng-template #footer>
            <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="deleteOpen = false" />
            <p-button label="Elimina" icon="pi pi-trash" severity="danger" [disabled]="busy()" (onClick)="remove(w)" />
          </ng-template>
        </p-dialog>
      }
    </div>
  `
})
export class WineDetailComponent implements OnInit {
  readonly api = inject(ApiService);
  readonly location = inject(Location);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  readonly wine = signal<Wine | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly zoneName = zoneLabel;
  readonly maxDate = today();
  drinkOpen = false;
  deleteOpen = false;
  drinkDate = today();
  readonly maxCopies = 24;
  duplicateOpen = false;
  duplicateCopies: number | null = 1;
  duplicatePurchaseDate = '';

  ngOnInit(): void {
    this.api.wine(Number(this.route.snapshot.paramMap.get('id'))).subscribe({
      next: w => this.wine.set(w),
      error: e => this.error.set(this.api.errorMessage(e))
    });
  }

  specificationsText(wine: Wine): string {
    return wine.specifications.map(specificationLabel).join(' · ') || '—';
  }

  openDuplicate(wine: Wine): void {
    this.duplicateCopies = 1;
    // Un vino già bevuto che si duplica è di solito un nuovo acquisto.
    this.duplicatePurchaseDate = wine.tasting_date ? today() : wine.purchase_date ?? '';
    this.duplicateOpen = true;
  }

  validCopies(): boolean {
    const copies = this.duplicateCopies;
    return Number.isInteger(copies) && copies! >= 1 && copies! <= this.maxCopies;
  }

  duplicate(wine: Wine): void {
    if (!this.validCopies()) {
      return;
    }
    this.busy.set(true);
    this.api.duplicate(wine.id, this.duplicateCopies!, this.duplicatePurchaseDate || null).subscribe({
      next: ({ created }) => {
        this.duplicateOpen = false;
        this.busy.set(false);
        this.notify('success', created === 1 ? 'Aggiunta 1 bottiglia in cantina' : `Aggiunte ${created} bottiglie in cantina`);
      },
      error: e => this.fail(e)
    });
  }

  openDrink(): void {
    this.drinkDate = today();
    this.drinkOpen = true;
  }

  drink(wine: Wine): void {
    this.busy.set(true);
    this.api.drink(wine.id, this.drinkDate).subscribe({
      next: w => {
        this.wine.set(w);
        this.drinkOpen = false;
        this.busy.set(false);
        this.notify('success', 'Spostato tra i vini bevuti');
      },
      error: e => this.fail(e)
    });
  }

  restore(wine: Wine): void {
    this.busy.set(true);
    this.api.restore(wine.id).subscribe({
      next: w => {
        this.wine.set(w);
        this.busy.set(false);
        this.notify('success', 'Bottiglia tornata in cantina');
      },
      error: e => this.fail(e)
    });
  }

  remove(wine: Wine): void {
    this.busy.set(true);
    this.api.remove(wine.id).subscribe({
      next: () => {
        this.deleteOpen = false;
        this.notify('success', 'Vino eliminato');
        this.router.navigateByUrl(wine.tasting_date ? '/bevuti' : '/cantina');
      },
      error: e => this.fail(e)
    });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.notify('error', this.api.errorMessage(error));
  }

  private notify(severity: 'success' | 'error', detail: string): void {
    this.messages.add({ severity, detail, life: 3000 });
  }
}
