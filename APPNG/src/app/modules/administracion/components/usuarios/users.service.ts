import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { ApiResponse, User, UserCreateRequest, UserPasswordRequest, UserProfile, UserResponse, UserUpdateRequest } from './models/user.model';

const JSON_HEADERS = new HttpHeaders({ Accept: 'application/json' });

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly baseUrl = `${environment.apiUrl}/user`;

  constructor(private readonly http: HttpClient) {}

  getProfiles(): Observable<UserProfile[]> {
    return this.http.get<UserProfile[]>(`${environment.apiUrl}/catalogos/perfiles`);
  }

  getUsers(): Observable<ApiResponse<User[]>> {
    return this.http
      .get<ApiResponse<UserResponse[]>>(`${this.baseUrl}/getusers`, { headers: JSON_HEADERS })
      .pipe(map((response) => ({
        ...response,
        body: Array.isArray(response.body) ? response.body.map((user) => this.toUser(user)) : null,
      })));
  }

  getUser(id: number): Observable<ApiResponse<User>> {
    return this.http
      .get<ApiResponse<UserResponse>>(`${this.baseUrl}/getuser/${id}`, { headers: JSON_HEADERS })
      .pipe(map((response) => this.sanitize(response)));
  }

  createUser(body: UserCreateRequest): Observable<ApiResponse<User>> {
    return this.http
      .post<ApiResponse<UserResponse>>(`${this.baseUrl}/adduser`, body, {
        headers: JSON_HEADERS.set('Content-Type', 'application/json'),
      })
      .pipe(map((response) => this.sanitize(response)));
  }

  updateUser(id: number, body: UserUpdateRequest): Observable<ApiResponse<User>> {
    return this.http
      .put<ApiResponse<UserResponse>>(`${this.baseUrl}/updateuser/${id}`, body, {
        headers: JSON_HEADERS.set('Content-Type', 'application/json'),
      })
      .pipe(map((response) => this.sanitize(response)));
  }

  updatePassword(request: UserPasswordRequest): Observable<ApiResponse<null>> {
    const body = new URLSearchParams();
    body.set('usuario', request.usuario);
    body.set('contrasenaactual', request.contrasenaactual);
    body.set('contrasenanueva', request.contrasenanueva);
    body.set('contrasenadoble', request.contrasenadoble);
    return this.http.put<ApiResponse<null>>(`${this.baseUrl}/updatepassword`, body.toString(), {
      headers: JSON_HEADERS.set('Content-Type', 'application/x-www-form-urlencoded'),
    });
  }

  deactivateUser(id: number): Observable<ApiResponse<null>> {
    return this.http
      .delete<ApiResponse<UserResponse>>(`${this.baseUrl}/deleteuser/${id}`, {
        headers: JSON_HEADERS,
      })
      .pipe(map((response) => ({ ...response, body: null })));
  }

  private sanitize(response: ApiResponse<UserResponse>): ApiResponse<User> {
    return { ...response, body: response.body ? this.toUser(response.body) : null };
  }

  private toUser(user: UserResponse): User {
    return {
      idUsuario: user.idUsuario,
      usuario: user.usuario,
      idPerfil: user.idPerfil,
      nombreUsuario: user.nombreUsuario,
      aPaternoUsuario: user.apaternoUsuario ?? user.aPaternoUsuario ?? null,
      aMaternoUsuario: user.amaternoUsuario ?? user.aMaternoUsuario ?? null,
      estatus: user.estatus,
      email: user.email,
      personId: user.personId,
      secret: null,
    };
  }
}
