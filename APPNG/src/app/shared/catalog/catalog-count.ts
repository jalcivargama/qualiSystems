export function catalogCountLabel(shown: number, total = shown): string {
  const noun = total === 1 ? 'registro' : 'registros';
  return shown === total ? `${total} ${noun}` : `${shown} de ${total} ${noun}`;
}
