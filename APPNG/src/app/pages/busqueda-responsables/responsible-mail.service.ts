import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../shared/models/response.type';

export interface MailAttachment {
  adjuntoB64: string;
  nombreArchivo: string;
}

export interface ResponsibleMailRequest {
  adjuntos: MailAttachment[];
  asunto: string;
  cuerpoCorreo: string;
  destinatarios: string[];
}

@Injectable({ providedIn: 'root' })
export class ResponsibleMailService {
  private readonly http = inject(HttpClient);

  send(payload: ResponsibleMailRequest): Observable<ApiResponse<Record<string, unknown>>> {
    return this.http.post<ApiResponse<Record<string, unknown>>>(
      `${environment.apiUrl}/catalogos/enviar-correos`,
      payload,
    );
  }
}
