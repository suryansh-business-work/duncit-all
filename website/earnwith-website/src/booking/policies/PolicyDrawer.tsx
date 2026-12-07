import { useRef } from 'react';
import { motion } from 'motion/react';
import { type BookingCopy, type SignupPolicy, policiesInView, type PolicyReadMode } from '@duncit/earn-meeting';
import { GHOST_BUTTON, PRIMARY_BUTTON } from '../ui';
import { PolicyNav } from './PolicyNav';
import { useDrawerFocus } from './useDrawerFocus';
import { usePolicyReader } from '@duncit/earn-meeting/react';

export interface PolicyDrawerProps {
  mode: PolicyReadMode;
  policies: readonly SignupPolicy[];
  copy: BookingCopy;
  /** Accept pressed: every policy shown, read to the end. */
  onAccept: (ids: string[]) => void;
  /** Deny pressed: every policy shown is taken out of the accepted set. */
  onDeny: (ids: string[]) => void;
  onClose: () => void;
}

/**
 * The policies, read in full before they are accepted. A side drawer that
 * covers 60% of a wide screen and all of a phone: one policy when its row was
 * opened, every signup policy one under another for Accept all. Accept stays
 * off until the text has been scrolled to the end; the side list follows the
 * policy in view and jumps to any other.
 *
 * The HTML comes from the Legal portal's admin-only editor, the same trust
 * boundary the main site's policy reader and the apps' policy dialogs rely on.
 */
export function PolicyDrawer({ mode, policies, copy, onAccept, onDeny, onClose }: Readonly<PolicyDrawerProps>) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const shown = policiesInView(mode, policies);
  const ids = shown.map((policy) => policy.id);
  const all = mode.kind === 'all';
  const reader = usePolicyReader(all ? 'all' : mode.id);
  useDrawerFocus(panelRef, onClose);

  const title = all ? copy.policyDrawerAllTitle : (shown[0]?.title ?? '');

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" tabIndex={-1} aria-label={copy.policyClose} className="absolute inset-0 h-full w-full cursor-default bg-frame/60" onClick={onClose} />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-drawer-title"
        className="relative flex h-full w-full flex-col bg-surface shadow-lift md:w-3/5"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-8">
          <h2 id="policy-drawer-title" className="font-head text-xl font-extrabold tracking-tight text-ink">
            {title}
          </h2>
          <button type="button" className={GHOST_BUTTON} onClick={onClose} aria-label={copy.policyClose}>
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {all && shown.length > 1 ? (
            <PolicyNav policies={shown} activeId={reader.activeId} label={copy.policyNavLabel} onJump={reader.scrollToSection} />
          ) : null}
          <div
            ref={reader.boxRef}
            onScroll={reader.onScroll}
            data-testid="policy-drawer-text"
            className="relative min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8"
          >
            {shown.map((policy) => (
              <section key={policy.id} ref={reader.sectionRef(policy.id)} aria-labelledby={`policy-${policy.id}`} className="pb-10">
                {all ? (
                  <h3 id={`policy-${policy.id}`} className="mb-4 font-head text-2xl font-extrabold tracking-tight text-ink">
                    {policy.title}
                  </h3>
                ) : (
                  <span id={`policy-${policy.id}`} className="sr-only">
                    {policy.title}
                  </span>
                )}
                {policy.content ? (
                  <div className="policy-body" dangerouslySetInnerHTML={{ __html: policy.content }} />
                ) : (
                  <p className="text-ink-soft">{copy.policyEmpty}</p>
                )}
              </section>
            ))}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-8">
          <p className="text-sm text-ink-soft" aria-live="polite">
            {reader.readToEnd ? copy.policyReadDone : copy.policyScrollHint}
          </p>
          <div className="flex gap-3">
            <button type="button" className={GHOST_BUTTON} onClick={() => onDeny(ids)}>
              {copy.policyDeny}
            </button>
            <button type="button" className={PRIMARY_BUTTON} disabled={!reader.readToEnd} onClick={() => onAccept(ids)}>
              {all ? copy.policyAcceptAllClose : copy.policyAccept}
            </button>
          </div>
        </footer>
      </motion.div>
    </div>
  );
}
