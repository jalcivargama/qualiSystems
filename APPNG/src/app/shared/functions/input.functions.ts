const CATALOG_UPPERCASE_LOCALE = 'es-MX';

/**
 * Homologa texto de catálogo a mayúsculas conservando acentos, ñ y espacios.
 * No recorta el valor: el trim se aplica al persistir.
 */
export function toCatalogUpperCase(value: string | null | undefined): string {
    return (value ?? '').toLocaleUpperCase(CATALOG_UPPERCASE_LOCALE);
}

/**
 * Homologa un campo opcional: vacío o nulo se conserva como null.
 */
export function toCatalogUpperCaseOrNull(value: string | null | undefined): string | null {
    if (value == null) return null;
    const trimmed = value.trim();
    return trimmed ? trimmed.toLocaleUpperCase(CATALOG_UPPERCASE_LOCALE) : null;
}

/**
 * Reescribe el valor del control en mayúsculas y conserva la posición del cursor.
 * Devuelve true cuando el valor cambió.
 */
export function applyCatalogUpperCaseToInput(
    input: HTMLInputElement | HTMLTextAreaElement,
): boolean {
    if (input.disabled || input.readOnly) return false;

    const current = input.value;
    const upper = toCatalogUpperCase(current);
    if (current === upper) return false;

    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = upper;
    if (start != null && end != null) {
        input.setSelectionRange(start, end);
    }
    return true;
}

/**
 * Función que transforma el texto de un input a mayúsculas inmediatamente
 * @param event Evento de teclado
 * @returns void
 */
export const transformInputToUpperCase = (event: KeyboardEvent, maxLength?: number) => {
    const inputElement = event.target as HTMLInputElement;
    if (!inputElement || !event.key) return;

    // Permitir atajos (pegar, copiar, cortar, seleccionar, etc.)
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const start = inputElement.selectionStart || 0;
    const end = inputElement.selectionEnd || 0;

    if (event.key.length === 1) { // Solo para caracteres imprimibles
        event.preventDefault();

        // Verificar si agregar un carácter excedería el maxLength
        if (maxLength) {
            const currentLength = inputElement.value.length;
            const selectedLength = end - start; // Cantidad de texto que será reemplazado
            const newLength = currentLength - selectedLength + 1;
            
            // Si excede el límite, no permitir la entrada
            if (newLength > maxLength) return;            
        }

        const newChar = event.key.toUpperCase();
        const value = inputElement.value;
        inputElement.value = value.slice(0, start) + newChar + value.slice(end);
        inputElement.setSelectionRange(start + 1, start + 1);
        inputElement.dispatchEvent(new Event('input', { bubbles: true }));
    }
}

/**
 * Función que transforma el texto de un input a minúsculas inmediatamente
 * @param event Evento de teclado
 * @returns void
 */
export const transformInputToLowerCase = (event: KeyboardEvent, maxLength?: number) => {
    const inputElement = event.target as HTMLInputElement;
    if (!inputElement || !event.key) return;

    // Permitir atajos (pegar, copiar, cortar, seleccionar, etc.)
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const start = inputElement.selectionStart || 0;
    const end = inputElement.selectionEnd || 0;

    if (event.key.length === 1) { // Solo para caracteres imprimibles
        event.preventDefault();

        if (maxLength) {
            const currentLength = inputElement.value.length;
            const selectedLength = end - start;
            const newLength = currentLength - selectedLength + 1;

            if (newLength > maxLength) return;
        }

        const newChar = event.key.toLowerCase();
        const value = inputElement.value;
        inputElement.value = value.slice(0, start) + newChar + value.slice(end);
        inputElement.setSelectionRange(start + 1, start + 1);
        inputElement.dispatchEvent(new Event('input', { bubbles: true }));
    }
}

/**
 * Normaliza texto pegado a minúsculas respetando maxLength.
 */
export const transformPasteToLowerCase = (event: ClipboardEvent, maxLength?: number) => {
    const inputElement = event.target as HTMLInputElement;
    if (!inputElement) return;

    event.preventDefault();

    let pasted = (event.clipboardData?.getData('text') ?? '').toLowerCase();
    if (!pasted) return;

    const start = inputElement.selectionStart || 0;
    const end = inputElement.selectionEnd || 0;
    const value = inputElement.value;

    if (maxLength) {
        const available = maxLength - (value.length - (end - start));
        if (available <= 0) return;
        pasted = pasted.slice(0, available);
    }

    inputElement.value = value.slice(0, start) + pasted + value.slice(end);
    const caret = start + pasted.length;
    inputElement.setSelectionRange(caret, caret);
    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Normaliza texto pegado a mayúsculas respetando maxLength.
 */
export const transformPasteToUpperCase = (event: ClipboardEvent, maxLength?: number) => {
    const inputElement = event.target as HTMLInputElement;
    if (!inputElement) return;

    event.preventDefault();

    let pasted = (event.clipboardData?.getData('text') ?? '').toUpperCase();
    if (!pasted) return;

    const start = inputElement.selectionStart || 0;
    const end = inputElement.selectionEnd || 0;
    const value = inputElement.value;

    if (maxLength) {
        const available = maxLength - (value.length - (end - start));
        if (available <= 0) return;
        pasted = pasted.slice(0, available);
    }

    inputElement.value = value.slice(0, start) + pasted + value.slice(end);
    const caret = start + pasted.length;
    inputElement.setSelectionRange(caret, caret);
    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
}