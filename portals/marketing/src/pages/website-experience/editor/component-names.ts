import type { Translate } from '@duncit/shell';
import { COMPONENT_LABEL } from '../copy/component-copy';
import { wordOf } from '../copy/words';

interface Named {
  id: string;
  type: string;
}

/** What each component is called, by its id: its type, numbered when there is more than one of it. */
export function componentNames(components: readonly Named[], t: Translate): Record<string, string> {
  const seen = new Map<string, number>();
  const names = components.map(({ id, type }) => {
    const label = wordOf(t, COMPONENT_LABEL, type);
    const number = (seen.get(type) ?? 0) + 1;
    seen.set(type, number);
    const many = components.filter((one) => one.type === type).length > 1;
    return [id, many ? t('marketing.websiteExperience.componentNumber', { vars: { name: label, n: String(number) } }) : label] as const;
  });
  return Object.fromEntries(names);
}
