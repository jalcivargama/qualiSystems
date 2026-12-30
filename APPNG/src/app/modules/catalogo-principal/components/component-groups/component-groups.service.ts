import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import type {
  ComponentGroup,
  ComponentGroupCreatedResponse,
  ComponentGroupCreateRequest,
  ComponentGroupMember,
  ComponentGroupMembersRequest,
  ComponentGroupMembersResponse,
  ComponentGroupUpdateRequest,
  ComponentGroupWithComponentsRequest,
} from './models/component-group.model';

@Injectable({ providedIn: 'root' })
export class ComponentGroupsService {
  private readonly baseUrl = `${environment.apiUrl}/catalogos/component-groups`;

  constructor(private readonly http: HttpClient) {}

  getGroups(): Observable<ComponentGroup[]> {
    return this.http.get<ComponentGroup[]>(this.baseUrl);
  }

  getGroup(id: number): Observable<ComponentGroup> {
    return this.http.get<ComponentGroup>(`${this.baseUrl}/${id}`);
  }

  createGroup(body: ComponentGroupCreateRequest): Observable<ComponentGroupCreatedResponse> {
    return this.http.post<ComponentGroupCreatedResponse>(this.baseUrl, body);
  }

  updateGroup(id: number, body: ComponentGroupUpdateRequest): Observable<ComponentGroup> {
    return this.http.put<ComponentGroup>(`${this.baseUrl}/${id}`, body);
  }

  deleteGroup(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  createGroupWithComponents(
    body: ComponentGroupWithComponentsRequest,
  ): Observable<ComponentGroupCreatedResponse> {
    return this.http.post<ComponentGroupCreatedResponse>(`${this.baseUrl}/with-components`, body);
  }

  getGroupComponents(id: number): Observable<ComponentGroupMember[]> {
    return this.http.get<ComponentGroupMember[]>(`${this.baseUrl}/${id}/components`);
  }

  updateGroupComponents(
    id: number,
    body: ComponentGroupMembersRequest,
  ): Observable<ComponentGroupMembersResponse> {
    return this.http.put<ComponentGroupMembersResponse>(`${this.baseUrl}/${id}/components`, body);
  }
}
