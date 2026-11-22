import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { version } from '../../package.json';
import { ApiService } from './core/api.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly api = inject(ApiService);
  private readonly router = inject(Router);
  title = 'TheCellar';
  readonly version = version;

  logout(): void {
    this.api.logout().subscribe({ complete: () => this.router.navigateByUrl('/login') });
  }
}
