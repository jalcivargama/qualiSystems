/** Validación del modal de eliminación de grupo por confirmación de nombre. */
export function canConfirmDeleteGroup(params: {
  ready: boolean;
  loading: boolean;
  deleting: boolean;
  groupName: string;
  confirmationName: string;
}): boolean {
  const expected = params.groupName.trim();
  const matches = expected.length > 0 && params.confirmationName.trim() === expected;
  return params.ready && !params.loading && !params.deleting && matches;
}
