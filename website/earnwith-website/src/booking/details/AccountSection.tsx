import { AnimatePresence, motion } from 'motion/react';
import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import { fill, type BookingCopy } from '../copy';
import { LoadState } from '../LoadState';
import type { SignupPolicy } from '../operations';
import { ERROR } from '../ui';
import type { DetailsValues } from './details.schema';

interface Props {
  control: Control<DetailsValues>;
  errors: FieldErrors<DetailsValues>;
  on: boolean;
  policies: { list: readonly SignupPolicy[]; loading: boolean; error: string | null; reload: () => void };
  mainSiteUrl: string;
  copy: BookingCopy;
}

const CHECK = 'flex items-start gap-3 text-sm text-ink';

/**
 * The visitor's switch: also create their Duncit account. Off by default.
 * When on, the same age and policy consent every signup door asks for slides
 * open under it, and the next step proves their WhatsApp number too.
 */
export function AccountSection({ control, errors, on, policies, mainSiteUrl, copy }: Readonly<Props>) {
  return (
    <div className="rounded-card border border-line bg-surface p-5">
      <Controller
        control={control}
        name="create_account"
        render={({ field }) => (
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id="account-switch-label" className="font-head text-base font-extrabold text-ink">
                {copy.accountSwitch}
              </p>
              <p id="account-switch-help" className="mt-1 text-sm text-ink-soft">
                {copy.accountSwitchHelp}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={field.value}
              aria-labelledby="account-switch-label"
              aria-describedby="account-switch-help"
              onClick={() => field.onChange(!field.value)}
              className={`relative h-8 w-14 shrink-0 rounded-full transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${field.value ? 'bg-primary-fill' : 'bg-line'}`}
            >
              <motion.span
                className="absolute top-1 left-1 h-6 w-6 rounded-full bg-on-primary shadow-soft"
                animate={{ x: field.value ? 24 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              />
            </button>
          </div>
        )}
      />
      <AnimatePresence initial={false}>
        {on ? (
          <motion.div
            key="consent"
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="grid gap-3 pt-5">
              <Controller
                control={control}
                name="age_confirmed"
                render={({ field }) => (
                  <label className={CHECK}>
                    <input type="checkbox" className="mt-0.5 accent-primary-fill" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />
                    {copy.ageLabel}
                  </label>
                )}
              />
              {errors.age_confirmed ? <p className={ERROR}>{errors.age_confirmed.message}</p> : null}
              <LoadState loading={policies.loading} error={policies.error} onRetry={policies.reload} loadingLabel={copy.loading} retryLabel={copy.retry} />
              <Controller
                control={control}
                name="accepted_policy_ids"
                render={({ field }) => (
                  <>
                    {policies.list.map((policy) => (
                      <label key={policy.id} className={CHECK}>
                        <input
                          type="checkbox"
                          className="mt-0.5 accent-primary-fill"
                          checked={field.value.includes(policy.id)}
                          onChange={(e) => field.onChange(e.target.checked ? [...field.value, policy.id] : field.value.filter((id) => id !== policy.id))}
                        />
                        <a className="underline decoration-primary underline-offset-4" href={`${mainSiteUrl}/policies/${policy.slug}`} target="_blank" rel="noopener noreferrer">
                          {fill(copy.policyLabel, { title: policy.title })}
                        </a>
                      </label>
                    ))}
                  </>
                )}
              />
              {errors.accepted_policy_ids ? <p className={ERROR}>{errors.accepted_policy_ids.message}</p> : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
