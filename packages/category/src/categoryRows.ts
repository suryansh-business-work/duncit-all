export { duplicateCategoryRows, isCompleteCategory } from '@duncit/utils';

/**
 * The message a react-hook-form error for the WHOLE list carries. A resolver
 * files a list-level issue ("add at least one", "too many") under `root` for a
 * field array and under `message` otherwise; per-row errors are not this.
 */
export function categoryRowsMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const { root, message } = error as { root?: { message?: unknown }; message?: unknown };
  const text = root?.message ?? message;
  return typeof text === 'string' ? text : '';
}
