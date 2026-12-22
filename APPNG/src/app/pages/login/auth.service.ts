import { Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { LoginDto } from './models/login.dto';
import { Observable, switchMap } from 'rxjs';
import { ApiResponse } from '../../shared/models/response.type';
import { LoginResponseDto } from './models/login.response.dto';
import { decrypt, encrypt } from '../../config/crypto';
import { CsrfService } from '../../core/csrf.service';

const TOKEN = 'TOKEN';
const NAME_UNAVAILABLE = 'Nombre no disponible';

function displayNameFromToken(token: string): string {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return NAME_UNAVAILABLE;
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='));
    const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
    const claims: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return NAME_UNAVAILABLE;
    const data = claims as Record<string, unknown>;
    const name = [data['NOM_USUARIO'], data['AP_USUARIO'], data['AM_USUARIO']]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .map((part) => part.trim())
      .join(' ');
    return name || NAME_UNAVAILABLE;
  } catch {
    return NAME_UNAVAILABLE;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly signedIn = signal(this.hasSession());
  private readonly name = signal(this.storedDisplayName());
  
  private baseUrl = environment.apiUrl;

  constructor(
    private http: HttpClient,
    private readonly router: Router,
    private readonly csrfService: CsrfService,
  ){}

  signOut(): void {
    sessionStorage.removeItem(TOKEN);
    this.signedIn.set(false);
    this.name.set('');
    void this.router.navigateByUrl('/login');
  }

  get displayName(): string {
    return this.name();
  }

  hasSession(): boolean {
    return sessionStorage.getItem(TOKEN) !== null;
  }



  login(loginDto: LoginDto) : Observable<ApiResponse<LoginResponseDto>>{
    return this.csrfService.prepareLogin().pipe(
      switchMap(() => this.http.post<ApiResponse<LoginResponseDto>>(`${this.baseUrl}/login`, loginDto)),
    );
  }

  setToken(token: string): void {
    sessionStorage.setItem(TOKEN, encrypt(token));
    this.name.set(displayNameFromToken(token));
  }

  private storedDisplayName(): string {
    const token = sessionStorage.getItem(TOKEN);
    if (!token) return '';
    try {
      return displayNameFromToken(decrypt(token));
    } catch {
      return NAME_UNAVAILABLE;
    }
  }

  encrypt(string: string) : string {
    return encrypt(string);
  }

  decrypt(string: string) : string {
    return decrypt(string);
  }
}
