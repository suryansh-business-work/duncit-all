import { useEffect, useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { GHOST_BUTTON } from './ui';

interface Props {
  heading: string;
  text?: string;
  /** Shown as a Back button when the step has one before it. */
  onBack?: (() => void) | null;
  backLabel: string;
  children: ReactNode;
}

/**
 * One step of the booking: slides in from the side and fades, then moves focus
 * to its heading so a screen reader announces where the visitor now is.
 * `MotionConfig reducedMotion="user"` above it turns the slide off for anyone
 * who asked their system for less motion.
 */
export function StepFrame({ heading, text, onBack, backLabel, children }: Readonly<Props>) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, x: 32 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -32 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <h3 ref={headingRef} tabIndex={-1} className="font-head text-2xl font-extrabold tracking-tight text-ink focus:outline-none sm:text-3xl">
        {heading}
      </h3>
      {text ? <p className="mt-2 text-base text-ink-soft">{text}</p> : null}
      <div className="mt-6">{children}</div>
      {onBack ? (
        <button type="button" className={`${GHOST_BUTTON} mt-6`} onClick={onBack}>
          <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          {backLabel}
        </button>
      ) : null}
    </motion.div>
  );
}
