/** A venue's application status, as a chip colour. */
export function venueStatusColor(status: string | null | undefined): 'success' | 'error' | 'warning' {
  if (status === 'APPROVED') return 'success';
  if (status === 'REJECTED') return 'error';
  return 'warning';
}
