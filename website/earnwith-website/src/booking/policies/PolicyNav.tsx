import type { SignupPolicy } from '@duncit/earn-meeting';

interface Props {
  policies: readonly SignupPolicy[];
  activeId: string | null;
  label: string;
  onJump: (id: string) => void;
}

const ITEM =
  'w-full shrink-0 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-ink-soft transition hover:text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary aria-[current=true]:bg-primary-light aria-[current=true]:text-ink max-md:w-auto max-md:whitespace-nowrap';

/**
 * The list of policies beside the text: a column on a wide screen, a row of
 * chips above the text on a phone. The one in view is marked as it scrolls by,
 * and a press jumps the text to that policy.
 */
export function PolicyNav({ policies, activeId, label, onJump }: Readonly<Props>) {
  return (
    <nav aria-label={label} className="border-line max-md:border-b md:w-64 md:shrink-0 md:overflow-y-auto md:border-r">
      <ul className="flex gap-1 p-3 max-md:overflow-x-auto md:flex-col">
        {policies.map((policy) => (
          <li key={policy.id} className="shrink-0">
            <button type="button" className={ITEM} aria-current={policy.id === activeId ? 'true' : undefined} onClick={() => onJump(policy.id)}>
              {policy.title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
