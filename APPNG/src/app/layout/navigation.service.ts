import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

export interface NavigationItem {
  label: string;
  route: string;
  icon: string;
}

export interface NavigationGroup {
  label: string;
  icon: string;
  items: NavigationItem[];
}

interface MenuItemResponse {
  nombre: string;
  ruta: string;
  icono: string;
}

interface MenuGroupResponse {
  nombre: string;
  ruta: string | null;
  items: MenuItemResponse[];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isMenuItem(value: unknown): value is MenuItemResponse {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return isNonEmptyString(item['nombre']) && isNonEmptyString(item['icono'])
    && isNonEmptyString(item['ruta']) && item['ruta'].startsWith('/') && !item['ruta'].startsWith('//');
}

function isMenuGroup(value: unknown): value is MenuGroupResponse {
  if (!value || typeof value !== 'object') return false;
  const group = value as Record<string, unknown>;
  if (!isNonEmptyString(group['nombre']) || (group['ruta'] !== null && !isNonEmptyString(group['ruta']))
    || !Array.isArray(group['items']) || !group['items'].every(isMenuItem)) return false;
  const items: MenuItemResponse[] = group['items'];
  return new Set(items.map((item) => item.ruta)).size === items.length;
}

@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly http = inject(HttpClient);

  getMenu(): Observable<NavigationGroup[]> {
    return this.http.get<unknown>(`${environment.apiUrl}/catalogos/me`).pipe(
      map((response) => {
        if (!Array.isArray(response) || !response.every(isMenuGroup)
          || new Set(response.map((group) => group.nombre)).size !== response.length) {
          throw new Error('La respuesta del menú contiene datos inválidos.');
        }
        return response.map((group) => ({
          label: group.nombre,
          icon: group.ruta ?? group.items[0]?.icono ?? 'components',
          items: group.items.map((item) => ({ label: item.nombre, route: item.ruta, icon: item.icono })),
        }));
      }),
    );
  }
}
