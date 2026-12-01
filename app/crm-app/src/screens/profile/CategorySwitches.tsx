import { fireAndForget, logs } from '@duncit/logs';

import type { SwitchSave } from '@/features/profile/useSwitchSave';
import { SwitchRow } from './SwitchRow';

interface Category {
  category: string;
  /** Codes, receipts and account notices: shown, but locked on. */
  required: boolean;
  enabled: boolean;
}

interface Props {
  categories: readonly Category[];
  /** The category's name and what it covers, in the reader's language. */
  copyOf: (category: string) => { label: string; description: string };
  alwaysOnLabel: string;
  save: SwitchSave;
  onChange: (category: string, enabled: boolean) => Promise<void>;
  /** Prefix of each row's testID (`${testID}-${category}`). */
  testID: string;
}

/** The kinds of message one channel sends, each with its switch. */
export function CategorySwitches({
  categories,
  copyOf,
  alwaysOnLabel,
  save,
  onChange,
  testID,
}: Readonly<Props>) {
  return (
    <>
      {categories.map(({ category, required, enabled }) => {
        const copy = copyOf(category);
        return (
          <SwitchRow
            key={category}
            label={copy.label}
            description={copy.description}
            checked={enabled}
            locked={required}
            lockedLabel={alwaysOnLabel}
            busy={save.busyKey === category}
            onChange={(next) =>
              fireAndForget(
                save.run(category, () => onChange(category, next)),
                logs.crmApp,
                'crm-app/CategorySwitches',
                'save',
              )
            }
            testID={`${testID}-${category}`}
          />
        );
      })}
    </>
  );
}
