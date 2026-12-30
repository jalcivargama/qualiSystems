import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { ToastService } from '../../core/toast.service';
import { PeopleService } from '../../modules/personas-y-roles/components/personas/people.service';
import { BusquedaComponentesComponent } from '../busqueda-componentes/busqueda-componentes.component';
import { ComponentSearchResult } from '../busqueda-componentes/models/component-search.model';
import { MailAttachment, ResponsibleMailService } from './responsible-mail.service';

@Component({
  selector: 'app-busqueda-responsables',
  imports: [BusquedaComponentesComponent, FormsModule, Button, Dialog, InputText, Textarea],
  templateUrl: './busqueda-responsables.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BusquedaResponsablesComponent {
  private readonly peopleService = inject(PeopleService);
  private readonly mailService = inject(ResponsibleMailService);
  private readonly toastService = inject(ToastService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  selectedResults: ComponentSearchResult[] = [];
  modalOpen = false;
  loadingRecipients = false;
  readingFiles = false;
  sending = false;
  asunto = '';
  cuerpoCorreo = '';
  adjuntos: MailAttachment[] = [];
  destinatarios: string[] = [];
  recipientError = '';
  formError = '';

  get canSend(): boolean {
    return !this.loadingRecipients && !this.readingFiles && !this.sending &&
      !this.recipientError && this.destinatarios.length > 0 &&
      Boolean(this.asunto.trim() && this.cuerpoCorreo.trim());
  }

  openMail(): void {
    if (this.modalOpen || this.sending) return;
    if (!this.selectedResults.length) {
      this.toastService.warning('Selecciona al menos un registro');
      return;
    }

    this.asunto = '';
    this.cuerpoCorreo = '';
    this.adjuntos = [];
    this.destinatarios = [];
    this.recipientError = '';
    this.formError = '';
    this.modalOpen = true;
    const responsibilities = this.selectedResults.flatMap((result) => result.responsibilities);
    const withoutResponsibilities = this.selectedResults.filter((result) => !result.responsibilities.length);
    if (withoutResponsibilities.length) {
      this.recipientError = `Hay registros sin responsables: ${withoutResponsibilities.map((result) => result.name).join(', ')}.`;
      return;
    }

    this.loadingRecipients = true;
    this.peopleService.getPeople().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (people) => {
        const emails = new Set<string>();
        const missing = new Set<string>();
        for (const responsibility of responsibilities) {
          const email = people.find((person) => person.personId === responsibility.personId)?.email?.trim();
          if (!email || !this.isValidEmail(email)) {
            missing.add(responsibility.fullName);
          } else {
            emails.add(email.toLowerCase());
          }
        }
        this.destinatarios = [...emails];
        this.recipientError = missing.size
          ? `No hay un correo válido para: ${[...missing].join(', ')}. Actualiza el catálogo de personas antes de enviar.`
          : '';
        this.loadingRecipients = false;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.loadingRecipients = false;
        this.recipientError = this.errorMessage(error);
        this.changeDetector.markForCheck();
      },
    });
  }

  async selectFiles(input: HTMLInputElement): Promise<void> {
    if (this.readingFiles || this.sending) return;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.formError = '';
    if (files.some((file) => !file.type.startsWith('image/') && file.type !== 'application/pdf')) {
      this.formError = 'Solo se permiten archivos de imagen y PDF.';
      return;
    }

    this.readingFiles = true;
    try {
      const attachments = await Promise.all(files.map((file) => this.readAttachment(file)));
      this.adjuntos = [...this.adjuntos, ...attachments];
    } catch (error) {
      this.formError = error instanceof Error ? error.message : 'No se pudieron leer los archivos adjuntos.';
    } finally {
      this.readingFiles = false;
      this.changeDetector.markForCheck();
    }
  }

  removeAttachment(index: number): void {
    this.adjuntos = this.adjuntos.filter((_, position) => position !== index);
  }

  send(): void {
    if (this.sending) return;
    if (!this.canSend) {
      this.formError = 'Completa el asunto, el mensaje y verifica los destinatarios y adjuntos.';
      return;
    }
    this.formError = '';
    this.sending = true;
    this.mailService.send({
      adjuntos: this.adjuntos,
      asunto: this.asunto.trim(),
      cuerpoCorreo: this.cuerpoCorreo,
      destinatarios: this.destinatarios,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.sending = false;
        this.modalOpen = false;
        this.adjuntos = [];
        this.toastService.success('Correos enviados correctamente');
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.sending = false;
        this.formError = this.errorMessage(error);
        this.changeDetector.markForCheck();
      },
    });
  }

  private readAttachment(file: File): Promise<MailAttachment> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      const fail = () => reject(new Error(`No se pudo leer el archivo ${file.name}.`));
      reader.onerror = fail;
      reader.onabort = fail;
      reader.onload = () => {
        if (typeof reader.result !== 'string' || !reader.result.includes(';base64,')) {
          fail();
          return;
        }
        resolve({
          nombreArchivo: file.name,
          adjuntoB64: reader.result.slice(reader.result.indexOf(',') + 1),
        });
      };
      reader.readAsDataURL(file);
    });
  }

  private isValidEmail(email: string): boolean {
    if (!email || email.length > 320) {
      return false;
    }

    const atIndex = email.indexOf('@');
    if (atIndex < 1 || atIndex !== email.lastIndexOf('@')) {
      return false;
    }

    const domain = email.slice(atIndex + 1);
    const dotIndex = domain.indexOf('.', 1);
    if (dotIndex === -1 || dotIndex === domain.length - 1) {
      return false;
    }

    for (const character of email) {
      if (!character.trim()) {
        return false;
      }
    }

    return true;
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 401) return 'No autorizado. Inicia sesión nuevamente para enviar correos.';
    if (error.status === 0) return 'No fue posible conectar con la API.';
    if (typeof error.error?.msg === 'string') return error.error.msg;
    if (typeof error.error?.message === 'string') return error.error.message;
    return `La API respondió con el estado ${error.status}.`;
  }
}
