import { useId, useState } from 'react';
import { Box, Checkbox, Link, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { acceptPolicies, denyPolicies, fill, type BookingCopy, type PolicyReadMode, type SignupPolicy } from '@duncit/earn-meeting';
import { PolicyDrawer } from './PolicyDrawer';

interface Props {
  policies: readonly SignupPolicy[];
  /** The accepted policy ids (the form's `accepted_policy_ids`). */
  value: readonly string[];
  onChange: (ids: string[]) => void;
  copy: BookingCopy;
}

/**
 * The signup policies, each accepted only after it has been read — the same
 * rules as the earnwith booking (@duncit/earn-meeting's policy-reading).
 *
 * Ticking a row opens that policy in the drawer; the tick lands when Accept is
 * pressed at the end of the text. Unticking needs no reading. Accept all, held
 * at the bottom of the list, opens every policy one under another.
 */
export function PolicyConsent({ policies, value, onChange, copy }: Readonly<Props>) {
  const [mode, setMode] = useState<PolicyReadMode | null>(null);
  const hintId = useId();
  const accepted = new Set(value);
  const done = policies.filter((policy) => accepted.has(policy.id)).length;
  const close = () => setMode(null);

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
              checked={accepted.has(policy.id)}
              slotProps={{ input: { 'aria-label': label, 'aria-describedby': hintId } }}
              onChange={(event) => (event.target.checked ? setMode({ kind: 'one', id: policy.id }) : onChange(denyPolicies(value, [policy.id])))}
            />
            <Link component="button" type="button" variant="body2" sx={{ textAlign: 'left' }} onClick={() => setMode({ kind: 'one', id: policy.id })}>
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
            {fill(copy.policyAcceptedCount, { done, total: policies.length })}
          </Typography>
          <Box>
            <DuncitButton variant="contained" onClick={() => setMode({ kind: 'all' })}>
              {copy.policyAcceptAll}
            </DuncitButton>
          </Box>
        </Paper>
      ) : null}
      {mode ? (
        <PolicyDrawer
          key={mode.kind === 'all' ? 'all' : mode.id}
          mode={mode}
          policies={policies}
          copy={copy}
          onAccept={(ids) => {
            onChange(acceptPolicies(value, ids));
            close();
          }}
          onDeny={(ids) => {
            onChange(denyPolicies(value, ids));
            close();
          }}
          onClose={close}
        />
      ) : null}
    </>
  );
}
