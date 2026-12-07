import { motion } from 'motion/react';
import { fill, progressLabel, progressPosition } from '@duncit/earn-meeting';
import type { ProgressProps } from '@duncit/earn-meeting/react';

/** Where the visitor is, as words for assistive tech and a filling bar for everyone. */
export function Progress({ steps, current, copy }: Readonly<ProgressProps>) {
  const { position, total, label } = progressPosition(steps, current, copy);
  return (
    <div className="mb-8">
      <p className="font-head text-xs font-extrabold tracking-wider text-primary-strong uppercase" aria-live="polite">
        {fill(copy.progress, { current: position, total })}
        <span className="sr-only"> — {label}</span>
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
            {progressLabel(step, copy)}
          </li>
        ))}
      </ol>
    </div>
  );
}
