import { HttpErrorResponse } from '@angular/common/http';

export type InfrastructureCatalogAction = 'list' | 'get' | 'create' | 'update' | 'delete';

export function resolveInfrastructureCatalogError(
  error: HttpErrorResponse,
  action: InfrastructureCatalogAction,
): string {
  const apiMessage = readApiMessage(error);
  if (apiMessage && !looksInternal(apiMessage)) {
    return apiMessage;
  }
  if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
  if (error.status === 403) return 'No tienes autorización para esta operación.';
  if (error.status === 404) {
    return action === 'delete'
      ? 'El detalle de infraestructura no existe o ya fue eliminado.'
      : 'La infraestructura no existe o ya fue eliminada.';
  }
  if (error.status === 409) {
    if (action === 'delete') {
      return 'No se puede eliminar: la infraestructura tiene registros relacionados.';
    }
    return 'Ya existe un conflicto de nombre o de protocolo y puerto.';
  }
  if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
  if (action === 'list') return 'No fue posible cargar el catálogo de infraestructura.';
  if (action === 'get') return 'No fue posible cargar la infraestructura seleccionada.';
  if (action === 'update') return 'No fue posible actualizar la infraestructura.';
  if (action === 'delete') return 'No fue posible eliminar el detalle de infraestructura.';
  return 'No fue posible crear la infraestructura.';
}

function readApiMessage(error: HttpErrorResponse): string {
  const body = error.error;
  if (body && typeof body === 'object') {
    if (typeof body.message === 'string' && body.message.trim()) return body.message.trim();
    if (typeof body.msg === 'string' && body.msg.trim()) return body.msg.trim();
  }
  if (typeof body === 'string' && body.trim()) return body.trim();
  return '';
}

function looksInternal(message: string): boolean {
  const value = message.toLowerCase();
  return (
    value.includes('sql') ||
    value.includes('hibernate') ||
    value.includes('constraint') ||
    value.includes('ora-') ||
    value.includes('jdbc')
  );
}
