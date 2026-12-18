import { useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { canFinishCounter, planForFlag, type VenueSmartFlagKey } from '@duncit/utils';
import { useSmartFlags } from '../common';
import { usePlanCopy } from './copy';
import PlanState from './PlanState';
import { VENUE_PLAN_STATUS } from './plans.documents';

interface Props {
  venueId: string;
  /** The tool opens when the plan has any of these. */
  flags: readonly VenueSmartFlagKey[];
  onSeePlans: () => void;
  children: ReactNode;
}

/**
 * A Venue Smart tool for a venue whose plan has it; otherwise which plan does,
 * and the way there. A tool Duncit has not switched on yet says so itself, so
 * no plan is sold for it. The server refuses a locked feature too, so a plan
 * that cannot be read opens the tool and lets the server answer. A counter
 * whose plan ended can still be opened to finish the bills already on it.
 */
export default function PlanLock({ venueId, flags, onSeePlans, children }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const { pending, isOn } = useSmartFlags();
  const switchedOn = flags.some(isOn);
  const [finishing, setFinishing] = useState<string | null>(null);
  const { data, error } = useQuery(VENUE_PLAN_STATUS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network', skip: !switchedOn });
  const held = data?.venuePlanStatus;
  const features = held?.features;
  // One answer, then the tool: never mounted on a guess and taken away again.
  if (flags.length > 0 && (pending || (switchedOn && !features && !error))) {
    return (
      <PlanState loading error={undefined} failedKey="" onRetry={onSeePlans} testId="plan-lock">
        {null}
      </PlanState>
    );
  }
  if (!switchedOn || !held || finishing === venueId || flags.some((flag) => held.features.includes(flag))) return <>{children}</>;
  const plan = t(`venuePlans.plans.${planForFlag(flags[0])}.name`);
  return (
    <Alert
      severity="info"
      data-testid="plan-locked"
      action={
        <>
          {canFinishCounter(held, flags) && (
            <DuncitButton size="small" color="inherit" onClick={() => setFinishing(venueId)}>
              {t('venuePlans.actions.finishBills')}
            </DuncitButton>
          )}
          <DuncitButton size="small" color="inherit" onClick={onSeePlans}>
            {t('venuePlans.actions.seePlans')}
          </DuncitButton>
        </>
      }
    >
      <AlertTitle>{t('venuePlans.locked.title', { vars: { plan } })}</AlertTitle>
      {t('venuePlans.locked.body', { vars: { plan } })}
    </Alert>
  );
}
