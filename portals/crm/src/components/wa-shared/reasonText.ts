import type { Translate } from '@duncit/shell';
import { waReasonKey } from '@duncit/utils';

/** The sentence of a limit or skip code; text the server already wrote stays as it is. */
export function reasonText(t: Translate, code: string): string {
  const key = waReasonKey(code);
  return key ? t(key) : code;
}
