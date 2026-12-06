import { motion } from 'motion/react';
import { fill, type BookingCopy } from './copy';
import type { Step } from './flow';

interface Props {
  steps: readonly Step[];
  current: number;
  copy: BookingCopy;
}

/** The label each counted step carries on the bar. */
function labelOf(step: Step, copy: BookingCopy): string {
  const labels: Partial<Record<Step, string>> = {
    category: copy.stepCategory,
    survey: copy.stepSurvey,
    slot: copy.stepSlot,
    details: copy.stepDetails,
  };
  return labels[step] ?? copy.stepVerify;
}

/** Where the visitor is, as words for assistive tech and a filling bar for everyone. */
export function Progress({ steps, current, copy }: Readonly<Props>) {
  const total = steps.length;
  const position = Math.min(current + 1, total);
  return (
    <div className="mb-8">
      <p className="font-head text-xs font-extrabold tracking-wider text-primary-strong uppercase" aria-live="polite">
        {fill(copy.progress, { current: position, total })}
        <span className="sr-only"> — {labelOf(steps[position - 1], copy)}</span>
      </p>
      <div className="mt-3 flex gap-2" aria-hidden="true">
        {steps.map((step, index) => (
          <div key={step} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <motion.div
              className="h-full rounded-full bg-primary-fill"
              initial={false}
              animate={{ width: index <= current ? '100%' : '0%' }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        ))}
      </div>
      <ol className="mt-2 hidden gap-2 sm:flex" aria-hidden="true">
        {steps.map((step, index) => (
          <li key={step} className={`flex-1 text-xs font-bold ${index <= current ? 'text-ink' : 'text-ink-soft'}`}>
            {labelOf(step, copy)}
          </li>
        ))}
      </ol>
    </div>
  );
}
