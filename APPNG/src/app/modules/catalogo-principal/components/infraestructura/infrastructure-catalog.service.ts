import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  CreatedInfrastructureResponse,
  InfrastructureCatalogListResponse,
  InfrastructureCatalogResponse,
  InfrastructureCreateRequest,
  InfrastructureUpdateRequest,
} from './models/infrastructure-catalog.model';

@Injectable({ providedIn: 'root' })
export class InfrastructureCatalogService {
  private readonly baseUrl = `${environment.apiUrl}/catalogos/infraestructuras`;

  constructor(private readonly http: HttpClient) {}

  list(): Observable<InfrastructureCatalogListResponse[]> {
    return this.http.get<InfrastructureCatalogListResponse[]>(this.baseUrl);
  }

  get(componentId: number): Observable<InfrastructureCatalogResponse> {
    return this.http.get<InfrastructureCatalogResponse>(`${this.baseUrl}/${componentId}`);
  }

  create(body: InfrastructureCreateRequest): Observable<CreatedInfrastructureResponse> {
    return this.http.post<CreatedInfrastructureResponse>(this.baseUrl, body);
  }

  update(componentId: number, body: InfrastructureUpdateRequest): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${componentId}`, body);
  }
}
