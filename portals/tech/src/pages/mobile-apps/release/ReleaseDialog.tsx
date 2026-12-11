import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import {
  Alert,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { AppGlyph } from '../AppIdentity';
import { targetKey } from '../labels';
import { LATEST_RELEASE_PREFLIGHT, RELEASE_PREFLIGHT, type ReleasePreflight } from '../queries';
import { PreflightChecks, PreflightFacts } from './PreflightFacts';
import { ReleaseNotesEditor } from './release-notes';
import { useReleaseAction, type ReleaseRequest } from './useReleaseAction';

/** The shares a staged rollout can start at; everyone is the default. */
const ROLLOUT_STEPS = [100, 50, 20, 10, 5, 1] as const;

interface Props {
  request: ReleaseRequest;
  onClose: () => void;
  /** Called once the push is recorded: the row carries on from there. */
  onReleased: () => void;
}

/** Read fresh each time the dialog opens: a check from a minute ago may no longer hold. */
function usePreflight(request: ReleaseRequest) {
  const one = useQuery(RELEASE_PREFLIGHT, {
    variables: request.kind === 'build' ? { build_id: request.buildId, target: request.target } : undefined,
    skip: request.kind !== 'build',
    fetchPolicy: 'network-only',
  });
  const latest = useQuery(LATEST_RELEASE_PREFLIGHT, {
    variables: request.kind === 'latest' ? { app: request.app, store: request.store } : undefined,
    skip: request.kind !== 'latest',
    fetchPolicy: 'network-only',
  });
  return {
    preflight: one.data?.releasePreflight ?? latest.data?.latestReleasePreflight ?? null,
    error: one.error ?? latest.error,
    // Only the query this request runs is not skipped; reading it again shows the checks as they now stand.
    refetch: () => fireAndForget(request.kind === 'build' ? one.refetch() : latest.refetch(), logs.portal.tech, 'ReleaseDialog', 'recheck'),
  };
}

interface BodyProps {
  preflight: ReleasePreflight;
  rolloutPct: number;
  onRollout: (pct: number) => void;
  acknowledged: boolean;
  onAcknowledge: (value: boolean) => void;
  onNotesSaved: () => void;
}

function ReleaseBody({ preflight, rolloutPct, onRollout, acknowledged, onAcknowledge, onNotesSaved }: Readonly<BodyProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      {!preflight.can_release && <Alert severity="error">{t('techMobile.releaseBlocked')}</Alert>}
      <PreflightFacts preflight={preflight} />
      {preflight.production && <ReleaseNotesEditor preflight={preflight} onSaved={onNotesSaved} />}
      <Divider />
      <PreflightChecks checks={preflight.checks} />
      {preflight.staged_rollout && (
        <TextField
          select
          label={t('techMobile.rolloutLabel')}
          helperText={t('techMobile.rolloutHint')}
          value={rolloutPct}
          onChange={(event) => onRollout(Number(event.target.value))}
        >
          {ROLLOUT_STEPS.map((pct) => (
            <MenuItem key={pct} value={pct}>
              {t('techMobile.rolloutOption', { vars: { pct: String(pct) } })}
            </MenuItem>
          ))}
        </TextField>
      )}
      {preflight.production && (
        <FormControlLabel
          control={<Checkbox checked={acknowledged} onChange={(event) => onAcknowledge(event.target.checked)} data-testid="release-acknowledge" />}
          label={t(preflight.distribution === 'PUBLIC' ? 'techMobile.acknowledgePublic' : 'techMobile.acknowledgePrivate', {
            vars: { app: preflight.app_name, version: preflight.version },
          })}
        />
      )}
    </Stack>
  );
}

/**
 * The check before every push: what would be sent, where, and everything in
 * its way. The server refuses the same things again, so this dialog explains
 * rather than protects. Mounted per request, so every opening starts clean.
 */
export default function ReleaseDialog({ request, onClose, onReleased }: Readonly<Props>) {
  const { t } = useTranslation();
  const { preflight, error, refetch } = usePreflight(request);
  const { release, busy } = useReleaseAction(() => {
    onReleased();
    onClose();
  });
  const [acknowledged, setAcknowledged] = useState(false);
  const [rolloutPct, setRolloutPct] = useState<number>(ROLLOUT_STEPS[0]);
  const ready = Boolean(preflight?.can_release) && (!preflight?.production || acknowledged);
  const actionKey = preflight ? targetKey(preflight.target, preflight.distribution !== 'PUBLIC') : 'techMobile.releaseAction';

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth data-testid="release-dialog">
      <DialogTitle>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {preflight && <AppGlyph audience={preflight.distribution === 'PUBLIC' ? 'PUBLIC' : 'ORGANIZATION'} />}
          <span>{t('techMobile.releaseTitle')}</span>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {!preflight && !error && <Skeleton height={320} data-testid="release-loading" />}
        {preflight && (
          <ReleaseBody
            preflight={preflight}
            rolloutPct={rolloutPct}
            onRollout={setRolloutPct}
            acknowledged={acknowledged}
            onAcknowledge={setAcknowledged}
            onNotesSaved={refetch}
          />
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton
          variant="contained"
          color={preflight?.production ? 'warning' : 'primary'}
          loading={busy}
          disabled={!ready}
          onClick={() => preflight && release(request, preflight, preflight.staged_rollout ? rolloutPct : null)}
          data-testid="release-confirm"
        >
          {t(actionKey)}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
