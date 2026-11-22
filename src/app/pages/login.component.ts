import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ApiService } from '../core/api.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, ButtonModule],
  template: `
    <form class="login" (ngSubmit)="submit()">
      <i class="pi pi-building-columns"></i>
      <h1>TheCellar</h1>
      <label class="field">
        <span>Password</span>
        <input type="password" name="password" autocomplete="current-password" required [(ngModel)]="password" />
      </label>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <p-button type="submit" label="Entra" icon="pi pi-sign-in" [loading]="busy()" [disabled]="!password" styleClass="w-full" />
    </form>
  `
})
export class LoginComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  password = '';
  readonly busy = signal(false);
  readonly error = signal('');

  submit(): void {
    this.busy.set(true);
    this.error.set('');
    this.api.login(this.password).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: e => {
        this.error.set(this.api.errorMessage(e));
        this.busy.set(false);
      }
    });
  }
}
