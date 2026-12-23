/** Storage can be blocked (private mode): a visitor it cannot read is treated as signed out. */
export function hasSession(): boolean {
  try {
    return !!localStorage.getItem('token');
  } catch {
    return false;
  }
}
