import { Routes } from '@angular/router';
import { authGuard } from './core/auth';

const list = () => import('./pages/wine-list.component').then(m => m.WineListComponent);
const form = () => import('./pages/wine-form.component').then(m => m.WineFormComponent);

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login.component').then(m => m.LoginComponent) },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/home.component').then(m => m.HomeComponent) },
      { path: 'cantina', loadComponent: list, data: { status: 'cellar' } },
      { path: 'cantina/:zone', loadComponent: list, data: { status: 'cellar' } },
      { path: 'bevuti', loadComponent: list, data: { status: 'drunk' } },
      { path: 'bevuti/:zone', loadComponent: list, data: { status: 'drunk' } },
      { path: 'vino/nuovo', loadComponent: form },
      { path: 'vino/:id/modifica', loadComponent: form },
      { path: 'vino/:id', loadComponent: () => import('./pages/wine-detail.component').then(m => m.WineDetailComponent) }
    ]
  },
  { path: '**', redirectTo: '' }
];
