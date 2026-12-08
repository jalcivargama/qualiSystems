import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../shared/models/response.type';
import type {
  ArchitectureGraphExpandRequest,
  ArchitectureGraphExpandResponse,
  ArchitectureGraphInitialResponse,
} from '../models/architecture-diagram.models';

@Injectable({ providedIn: 'root' })
export class ArchitectureDiagramApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/catalogos/architecture`;

  getGroupGraph(groupId: number): Observable<ArchitectureGraphInitialResponse> {
    return this.http
      .get<ArchitectureGraphInitialResponse | ApiResponse<ArchitectureGraphInitialResponse>>(
        `${this.baseUrl}/groups/${groupId}/graph`,
      )
      .pipe(map((response) => this.unwrapInitial(response)));
  }

  getComponentGraph(componentId: number): Observable<ArchitectureGraphInitialResponse> {
    return this.http
      .get<ArchitectureGraphInitialResponse | ApiResponse<ArchitectureGraphInitialResponse>>(
        `${this.baseUrl}/components/${componentId}/graph`,
      )
      .pipe(map((response) => this.unwrapInitial(response)));
  }

  expandGraph(
    body: ArchitectureGraphExpandRequest,
  ): Observable<ArchitectureGraphExpandResponse> {
    return this.http
      .post<ArchitectureGraphExpandResponse | ApiResponse<ArchitectureGraphExpandResponse>>(
        `${this.baseUrl}/graph/expand`,
        body,
      )
      .pipe(map((response) => this.unwrapExpand(response)));
  }

  private unwrapInitial(
    response: ArchitectureGraphInitialResponse | ApiResponse<ArchitectureGraphInitialResponse>,
  ): ArchitectureGraphInitialResponse {
    const value = this.payload(response);
    if (
      !value ||
      typeof value !== 'object' ||
      !('rootType' in value) ||
      !('rootId' in value) ||
      !('nodes' in value) ||
      !('edges' in value) ||
      !('groups' in value)
    ) {
      throw new Error('El endpoint de grafo inicial no devolvió una estructura válida.');
    }
    return value as ArchitectureGraphInitialResponse;
  }

  private unwrapExpand(
    response: ArchitectureGraphExpandResponse | ApiResponse<ArchitectureGraphExpandResponse>,
  ): ArchitectureGraphExpandResponse {
    const value = this.payload(response);
    if (
      !value ||
      typeof value !== 'object' ||
      !('addedGroups' in value) ||
      !('addedNodes' in value) ||
      !('addedEdges' in value)
    ) {
      throw new Error('El endpoint de expansión no devolvió una estructura válida.');
    }
    return value as ArchitectureGraphExpandResponse;
  }

  private payload<T>(response: T | ApiResponse<T>): T {
    if (
      response &&
      typeof response === 'object' &&
      'body' in response &&
      (response as ApiResponse<T>).body !== undefined
    ) {
      return (response as ApiResponse<T>).body as T;
    }
    return response as T;
  }
}
