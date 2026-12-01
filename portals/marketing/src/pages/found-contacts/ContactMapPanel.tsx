import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { fireAndForget, logs } from '@duncit/logs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import FoundContactsTable from './FoundContactsTable';
import { foundCountLabel, foundSourceLabel } from './labels';
import { AUDIENCE_CONTACT_MAP, MARK_AUDIENCE_CONTACTS_SEEN, REFRESH_AUDIENCE_CONTACTS } from './queries';
import type { AudienceContactMap } from './types';

/** How many contacts of each kind, and where they were found. */
function Counts({ map }: Readonly<{ map: AudienceContactMap }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }} data-testid="contact-map-counts">
      {map.found.map(({ found, count }) => (
        <Chip key={found} color="success" label={foundCountLabel(t, found, count)} />
      ))}
      {map.sources.map(({ source, count }) => (
        <Chip key={source} variant="outlined" label={`${foundSourceLabel(t, source)} · ${count.toLocaleString()}`} />
      ))}
    </Stack>
  );
}

interface Props {
  listId: string;
  /** Told when everybody was last looked up; the members show what that found. Pass a stable function. */
  onChecked: (at: string) => void;
}

/**
 * What the contact mapping found for a saved list: said when there is something
 * new, counted, and listed on request. Looking again, or marking it read, answers
 * with the whole mapping, which is what is shown next.
 */
export default function ContactMapPanel({ listId, onChecked }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState<AudienceContactMap>();
  const [error, setError] = useState<unknown>(null);
  const asked = useQuery<{ audienceContactMap: AudienceContactMap }>(AUDIENCE_CONTACT_MAP, { variables: { list_id: listId }, fetchPolicy: 'network-only' });
  const [refresh, refreshing] = useMutation<{ refreshAudienceContacts: AudienceContactMap }>(REFRESH_AUDIENCE_CONTACTS, { variables: { list_id: listId } });
  const [markSeen, marking] = useMutation<{ markAudienceContactsSeen: AudienceContactMap }>(MARK_AUDIENCE_CONTACTS_SEEN, { variables: { list_id: listId } });

  const map = changed ?? asked.data?.audienceContactMap ?? null;
  const checkedAt = map?.checked_at ?? '';
  const problem = error ?? asked.error;
  const busy = refreshing.loading || (asked.loading && !map);

  useEffect(() => {
    if (checkedAt) onChecked(checkedAt);
  }, [checkedAt, onChecked]);

  const act = (what: string, work: () => Promise<AudienceContactMap | undefined>) => {
    const run = async () => {
      setError(null);
      try {
        setChanged(await work());
      } catch (error_) {
        logs.portal.marketing.error('ContactMapPanel', what, { error: error_ });
        setError(error_);
      }
    };
    fireAndForget(run(), logs.portal.marketing, 'ContactMapPanel', what);
  };
  const again = () => act('refresh', async () => (await refresh()).data?.refreshAudienceContacts);
  const seen = () => act('seen', async () => (await markSeen()).data?.markAudienceContactsSeen);

  return (
    <SectionCard
      title={t('marketing.foundContacts.title')}
      subtitle={checkedAt ? t('marketing.foundContacts.checkedAt', { vars: { time: formatDateTime(checkedAt) } }) : undefined}
      action={
        <DuncitButton size="small" startIcon={<RefreshIcon />} disabled={busy} onClick={again}>
          {busy ? t('marketing.foundContacts.checking') : t('marketing.foundContacts.again')}
        </DuncitButton>
      }
    >
      <Stack spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.foundContacts.intro')}
        </Typography>
        {Boolean(problem) && <Alert severity="error">{parseApiError(problem, t('marketing.foundContacts.failed'))}</Alert>}
        <Stack role="status" aria-live="polite" spacing={1.5}>
          {map && map.new_people > 0 && (
            <Alert
              severity="success"
              data-testid="contact-map-new"
              action={
                <DuncitButton size="small" color="inherit" disabled={marking.loading} onClick={seen}>
                  {t('marketing.foundContacts.markRead')}
                </DuncitButton>
              }
            >
              {t('marketing.foundContacts.notice', { count: map.new_people })}
            </Alert>
          )}
          {map?.people === 0 && <Typography variant="body2">{t('marketing.foundContacts.none')}</Typography>}
          {map && map.people > 0 && <Counts map={map} />}
        </Stack>
        {map && map.people > 0 && (
          <>
            <DuncitButton size="small" sx={{ alignSelf: 'flex-start' }} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? t('marketing.foundContacts.hide') : t('marketing.foundContacts.show')}
            </DuncitButton>
            {open && <FoundContactsTable listId={listId} version={checkedAt} />}
          </>
        )}
      </Stack>
    </SectionCard>
  );
}
