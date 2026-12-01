import { Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { COMPONENT_LABEL } from '../copy/component-copy';
import { HIDDEN_REASON_LABEL, PLACEMENT_LABEL, wordOf } from '../copy/words';
import type { FrameState } from './bridge';
import type { PreviewControls } from './usePreviewControls';

interface Props {
  state: FrameState;
  /** What each component is called, by its id. One of another record is called by its type. */
  names: Readonly<Record<string, string>>;
  send: PreviewControls['send'];
}

/** What the page drew and where, what it left out and why, and what broke. */
export default function PreviewReport({ state, names, send }: Readonly<Props>) {
  const { t } = useTranslation();
  const { rendered, hidden, errors } = state;
  const nameOf = (id: string, type = ''): string => names[id] ?? (type ? wordOf(t, COMPONENT_LABEL, type) : t('marketing.websiteExperience.preview.otherComponent'));
  return (
    <Stack spacing={1} data-testid="preview-report">
      <Typography variant="subtitle2" component="h3" aria-live="polite">
        {t('marketing.websiteExperience.preview.drawn', { vars: { drawn: String(rendered.length), hidden: String(hidden.length) } })}
      </Typography>
      <List dense disablePadding aria-label={t('marketing.websiteExperience.preview.report')}>
        {rendered.map(({ component_id, type, placement }) => (
          <ListItem
            key={`drawn-${component_id}`}
            disableGutters
            secondaryAction={
              <DuncitButton size="small" onClick={() => send({ type: 'highlight', component_id })}>
                {t('marketing.websiteExperience.preview.show', { vars: { name: nameOf(component_id, type) } })}
              </DuncitButton>
            }
          >
            <ListItemText primary={nameOf(component_id, type)} secondary={wordOf(t, PLACEMENT_LABEL, placement)} />
          </ListItem>
        ))}
        {hidden.map(({ component_id, reason }) => (
          <ListItem key={`hidden-${component_id}`} disableGutters>
            <ListItemText primary={nameOf(component_id)} secondary={wordOf(t, HIDDEN_REASON_LABEL, reason)} />
            <Chip size="small" label={t('marketing.websiteExperience.preview.notDrawn')} />
          </ListItem>
        ))}
        {errors.map(({ component_id, message }) => (
          <ListItem key={`error-${component_id}`} disableGutters>
            <ListItemText primary={nameOf(component_id)} secondary={message} slotProps={{ secondary: { color: 'error' } }} />
            <Chip size="small" color="error" label={t('marketing.websiteExperience.hidden.error')} />
          </ListItem>
        ))}
      </List>
    </Stack>
  );
}
