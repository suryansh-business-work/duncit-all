import { useState, type KeyboardEvent } from 'react';
import { Alert, FormHelperText, LinearProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import PodPicker from '../../pod-promos-page/preview/PodPicker';
import PodTargetCard from './PodTargetCard';
import { usePodTarget } from './usePodTarget';

type Mode = 'pick' | 'link';

interface Props {
  /** The found pod's id; '' until one is found. */
  value: string;
  onChange: (podId: string) => void;
  /** The form's message when no pod was found yet. */
  error?: string;
  disabled: boolean;
}

/**
 * The pod a banner is for, two ways: pick it from the upcoming pods, or paste
 * a link to its page (or its short link, or its id). Either way the server
 * reads the pod and its banner words, and only a pod it accepts is chosen.
 */
export default function PodTargetField({ value, onChange, error, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('pick');
  const [link, setLink] = useState('');
  const { state, find, clear } = usePodTarget();

  const resolve = async (ref: string) => {
    onChange('');
    const target = await find(ref);
    if (target) onChange(target.pod_id);
  };
  const run = (ref: string) => fireAndForget(resolve(ref), logs.portal.marketing, 'banners', 'podBannerTarget');

  const switchMode = (next: Mode | null) => {
    if (!next || next === mode) return;
    setMode(next);
    clear();
    onChange('');
  };

  const onLinkKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter finds the pod; it must not submit the whole banner form.
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (link.trim()) run(link.trim());
  };

  return (
    <Stack spacing={1.5} data-testid="pod-target-field">
      <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_event, next: Mode | null) => switchMode(next)} aria-label={t('marketing.banners.podHow')} disabled={disabled}>
        <ToggleButton value="pick" data-testid="pod-mode-pick">
          {t('marketing.banners.podPick')}
        </ToggleButton>
        <ToggleButton value="link" data-testid="pod-mode-link">
          {t('marketing.banners.podLink')}
        </ToggleButton>
      </ToggleButtonGroup>
      {mode === 'pick' ? (
        <PodPicker selectedId={value || null} onPick={(candidate) => run(candidate.id)} />
      ) : (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
          <TextField
            size="small"
            fullWidth
            label={t('marketing.banners.podLinkLabel')}
            helperText={t('marketing.banners.podLinkHint')}
            value={link}
            disabled={disabled}
            onChange={(event) => setLink(event.target.value)}
            onKeyDown={onLinkKey}
            slotProps={{ htmlInput: { 'data-testid': 'pod-link-input' } }}
          />
          <DuncitButton variant="outlined" startIcon={<SearchIcon />} disabled={disabled || !link.trim() || state.status === 'loading'} onClick={() => run(link.trim())} data-testid="pod-link-find">
            {t('marketing.banners.podFind')}
          </DuncitButton>
        </Stack>
      )}
      <div aria-live="polite">
        {state.status === 'loading' && <LinearProgress aria-label={t('marketing.banners.podFinding')} />}
        {state.status === 'error' && (
          <Alert severity="error" data-testid="pod-target-error">
            {state.message}
          </Alert>
        )}
        {state.status === 'found' && (
          <Stack spacing={1}>
            <Typography variant="caption" color="text.secondary">
              {t('marketing.banners.podFound')}
            </Typography>
            <PodTargetCard target={state.target} />
          </Stack>
        )}
      </div>
      {error && state.status === 'idle' && <FormHelperText error>{error}</FormHelperText>}
    </Stack>
  );
}
