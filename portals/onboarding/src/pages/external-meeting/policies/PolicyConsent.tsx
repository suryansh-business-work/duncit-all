import { useId } from 'react';
import { Box, Checkbox, Link, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fill } from '@duncit/earn-meeting';
import { usePolicyConsent, type PolicyConsentProps } from '@duncit/earn-meeting/react';
import { PolicyDrawer } from './PolicyDrawer';

/**
 * The signup policies, each accepted only after it has been read — the same
 * rules as the earnwith booking (@duncit/earn-meeting's policy-reading).
 *
 * Ticking a row opens that policy in the drawer; the tick lands when Accept is
 * pressed at the end of the text. Unticking needs no reading. Accept all, held
 * at the bottom of the list, opens every policy one under another.
 */
export function PolicyConsent({ policies, value, onChange, copy }: Readonly<PolicyConsentProps>) {
  const consent = usePolicyConsent(policies, value, onChange);
  const hintId = useId();

  return (
    <>
      <span id={hintId} hidden>
        {copy.policyOpenHint}
      </span>
      {policies.map((policy) => {
        const label = fill(copy.policyLabel, { title: policy.title });
        return (
          <Stack key={policy.id} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Checkbox
              checked={consent.isAccepted(policy.id)}
              slotProps={{ input: { 'aria-label': label, 'aria-describedby': hintId } }}
              onChange={(event) => consent.toggle(policy.id, event.target.checked)}
            />
            <Link component="button" type="button" variant="body2" sx={{ textAlign: 'left' }} onClick={() => consent.open(policy.id)}>
              {label}
            </Link>
          </Stack>
        );
      })}
      {policies.length ? (
        <Paper
          square
          elevation={0}
          sx={{ position: 'sticky', bottom: 0, zIndex: 1, borderTop: 1, borderColor: 'divider', py: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
        >
          <Typography variant="body2" aria-live="polite" sx={{ color: 'text.secondary' }}>
            {fill(copy.policyAcceptedCount, { done: consent.done, total: policies.length })}
          </Typography>
          <Box>
            <DuncitButton variant="contained" onClick={consent.openAll}>
              {copy.policyAcceptAll}
            </DuncitButton>
          </Box>
        </Paper>
      ) : null}
      {consent.mode ? (
        <PolicyDrawer key={consent.drawerKey} mode={consent.mode} policies={policies} copy={copy} onAccept={consent.accept} onDeny={consent.deny} onClose={consent.close} />
      ) : null}
    </>
  );
}
