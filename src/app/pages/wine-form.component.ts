import { Location } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, resizePhoto } from '../core/api.service';
import { DENOMINATIONS, SPECIFICATIONS, specificationLabel, today, Wine, WineCategory, WineInput, WineType } from '../core/models';

const OTHER = '__altro__';

@Component({
  selector: 'app-wine-form',
  imports: [ReactiveFormsModule, ButtonModule],
  template: `
    <form class="page wine-form" [formGroup]="form" (ngSubmit)="save()">
      <button type="button" class="back" (click)="location.back()"><i class="pi pi-angle-left"></i> Indietro</button>
      <h1>{{ id ? 'Modifica vino' : 'Nuovo vino' }}</h1>

      <div class="photo-field">
        @if (preview()) { <img [src]="preview()" alt="Anteprima etichetta" /> }
        @else { <span class="photo-empty"><i class="pi pi-camera"></i></span> }
        <div>
          <div class="photo-actions">
            <label class="file-btn camera-btn"><i class="pi pi-camera"></i> Scatta foto
              <input type="file" accept="image/*" capture="environment" (change)="pickPhoto($event)" />
            </label>
            <label class="file-btn"><i class="pi pi-images"></i> Scegli foto
              <input type="file" accept="image/*" (change)="pickPhoto($event)" />
            </label>
          </div>
          @if (preview()) { <button type="button" class="danger-link" (click)="clearPhoto()">Rimuovi</button> }
        </div>
      </div>

      <div class="grid">
        <label class="field"><span>Tipologia *</span>
          <select formControlName="type"><option value="rosso">Rosso</option><option value="bianco">Bianco</option><option value="rosa">Rosa</option></select>
        </label>
        <label class="field"><span>Categoria *</span>
          <select formControlName="category"><option value="fermo">Fermo</option><option value="spumante">Spumante</option><option value="passito">Passito</option></select>
        </label>
      </div>

      <label class="field"><span>Denominazione</span>
        <select formControlName="denominationChoice">
          <option value="">—</option>
          @for (d of denominations; track d) { <option [value]="d">{{ d }}</option> }
          <option [value]="other">Altro…</option>
        </select>
      </label>
      @if (form.controls.denominationChoice.value === other) {
        <label class="field"><span>Denominazione (testo)</span><input formControlName="denominationCustom" maxlength="60" /></label>
      }
      <label class="field"><span>Nome denominazione</span><input formControlName="denomination_name" maxlength="190" /></label>

      <label class="field"><span>Produttore *</span><input formControlName="producer" maxlength="190" autocomplete="off" /></label>
      <label class="field"><span>Nome vino *</span><input formControlName="name" maxlength="190" autocomplete="off" /></label>

      <fieldset class="spec-field">
        <legend>Specifiche</legend>
        <div class="spec-options">
          @for (s of specificationOptions; track s) {
            <label class="spec-option cap" [class.selected]="isSpecSelected(s)">
              <input type="checkbox" [checked]="isSpecSelected(s)" (change)="toggleSpec(s)" />
              {{ specificationLabel(s) }}
            </label>
          }
        </div>
      </fieldset>

      <div class="grid">
        <label class="field"><span>Annata</span><input formControlName="vintage" maxlength="50" /></label>
        <label class="field"><span>Gradazione % vol</span><input formControlName="alcohol" inputmode="decimal" /></label>
      </div>

      <label class="field"><span>Vitigni</span><textarea rows="2" formControlName="grapes"></textarea></label>
      <label class="field"><span>Premi</span><textarea rows="2" formControlName="awards"></textarea></label>
      <label class="field"><span>Note</span><textarea rows="4" formControlName="notes"></textarea></label>

      <div class="grid">
        <label class="field"><span>Data acquisto</span><input type="date" formControlName="purchase_date" /></label>
        <label class="field"><span>Data assaggio</span><input type="date" formControlName="tasting_date" [max]="maxDate" /></label>
      </div>

      @if (form.controls.tasting_date.value) { <p class="hint">Con la data di assaggio il vino va nell'archivio dei bevuti.</p> }
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <p-button type="submit" label="Salva" icon="pi pi-save" [loading]="busy()" [disabled]="form.invalid" styleClass="w-full" />
    </form>
  `
})
export class WineFormComponent implements OnInit, OnDestroy {
  readonly location = inject(Location);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  readonly denominations = DENOMINATIONS;
  readonly specificationOptions = SPECIFICATIONS;
  readonly specificationLabel = specificationLabel;
  readonly other = OTHER;
  readonly maxDate = today();
  readonly id = Number(this.route.snapshot.paramMap.get('id')) || null;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly preview = signal<string | null>(null);
  private photo: File | null = null;
  private removePhoto = false;
  private objectUrl: string | null = null;

  readonly form = this.fb.group({
    producer: ['', [Validators.required, Validators.maxLength(190)]],
    name: ['', [Validators.required, Validators.maxLength(190)]],
    vintage: [''],
    alcohol: ['', Validators.pattern(/^\d{1,2}([.,]\d{1,2})?$/)],
    type: ['rosso' as WineType, Validators.required],
    category: ['fermo' as WineCategory, Validators.required],
    denominationChoice: [''],
    denominationCustom: [''],
    denomination_name: [''],
    specifications: this.fb.control<string[]>([]),
    purchase_date: [today()],
    tasting_date: [''],
    grapes: [''],
    awards: [''],
    notes: ['']
  });

  ngOnInit(): void {
    if (this.id) {
      this.api.wine(this.id).subscribe({
        next: wine => this.fill(wine),
        error: e => this.error.set(this.api.errorMessage(e))
      });
    }
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  private fill(w: Wine): void {
    const denomination = w.denomination ?? '';
    const known = !denomination || DENOMINATIONS.includes(denomination);
    this.form.patchValue({
      producer: w.producer,
      name: w.name,
      vintage: w.vintage ?? '',
      alcohol: w.alcohol === null ? '' : String(w.alcohol),
      type: w.type,
      category: w.category,
      denominationChoice: known ? denomination : OTHER,
      denominationCustom: known ? '' : denomination,
      denomination_name: w.denomination_name ?? '',
      specifications: w.specifications,
      purchase_date: w.purchase_date ?? '',
      tasting_date: w.tasting_date ?? '',
      grapes: w.grapes ?? '',
      awards: w.awards ?? '',
      notes: w.notes ?? ''
    });
    this.preview.set(w.has_photo ? this.api.photoUrl(w) : null);
  }

  isSpecSelected(value: string): boolean {
    return this.form.controls.specifications.value.includes(value);
  }

  toggleSpec(value: string): void {
    const control = this.form.controls.specifications;
    control.setValue(control.value.includes(value) ? control.value.filter(s => s !== value) : [...control.value, value]);
    control.markAsDirty();
  }

  pickPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.revokePreview();
    this.photo = file;
    this.removePhoto = false;
    this.objectUrl = URL.createObjectURL(file);
    this.preview.set(this.objectUrl);
  }

  clearPhoto(): void {
    this.revokePreview();
    this.photo = null;
    this.removePhoto = true;
    this.preview.set(null);
  }

  private revokePreview(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private payload(): WineInput {
    const { denominationChoice, denominationCustom, ...v } = this.form.getRawValue();
    return {
      ...v,
      denomination: (denominationChoice === OTHER ? denominationCustom : denominationChoice) || null,
      purchase_date: v.purchase_date || null,
      tasting_date: v.tasting_date || null,
      vintage: v.vintage || null,
      alcohol: v.alcohol || null,
      denomination_name: v.denomination_name || null,
      grapes: v.grapes || null,
      awards: v.awards || null,
      notes: v.notes || null
    };
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    let saved: Wine;
    try {
      saved = await firstValueFrom(this.id ? this.api.update(this.id, this.payload()) : this.api.create(this.payload()));
    } catch (e) {
      this.error.set(this.api.errorMessage(e));
      this.busy.set(false);
      return;
    }

    // Il vino è già salvato: un errore sulla foto non deve far perdere i dati.
    try {
      if (this.photo) {
        await firstValueFrom(this.api.uploadPhoto(saved.id, await resizePhoto(this.photo)));
      } else if (this.removePhoto && saved.has_photo) {
        await firstValueFrom(this.api.deletePhoto(saved.id));
      }
      this.messages.add({ severity: 'success', detail: 'Vino salvato', life: 3000 });
    } catch {
      this.messages.add({ severity: 'warn', detail: 'Vino salvato, ma la foto non è stata aggiornata', life: 5000 });
    }
    this.router.navigate(['/vino', saved.id], { replaceUrl: true });
  }
}
