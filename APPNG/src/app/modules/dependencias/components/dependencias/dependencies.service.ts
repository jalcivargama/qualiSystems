import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { Dependency, DependencyRequest } from './models/dependency.model';

@Injectable({ providedIn: 'root' })
export class DependenciesService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  getAllDependencies(): Observable<Dependency[]> {
    return this.http.get<Dependency[]>(`${this.baseUrl}/catalogos/dependencies`);
  }

  /** Dependencias directas donde el componente es origen o destino. */
  getDependenciesByComponentId(componentId: number): Observable<Dependency[]> {
    const params = new HttpParams().set('componentId', String(componentId));
    return this.http.get<Dependency[]>(`${this.baseUrl}/catalogos/dependencies`, { params });
  }

  createDependency(body: DependencyRequest): Observable<Dependency> {
    return this.http.post<Dependency>(`${this.baseUrl}/catalogos/dependencies`, body);
  }

  updateDependency(id: number, body: DependencyRequest): Observable<Dependency> {
    return this.http.put<Dependency>(`${this.baseUrl}/catalogos/dependencies/${id}`, body);
  }

  deleteDependency(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/catalogos/dependencies/${id}`);
  }
}
