import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DashboardSystem {
  nombre: string;
  alias: string;
  criticidad: string;
}

export interface DashboardResponse {
  sistemas: string;
  sistemasexternos: string;
  sistemasinternos: string;
  sistemascriticos: string;
  sistemasasociados: DashboardSystem[];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  getDashboard(): Observable<DashboardResponse> {
    return this.http.get<DashboardResponse>(`${environment.apiUrl}/catalogos/dashboard`);
  }
}
