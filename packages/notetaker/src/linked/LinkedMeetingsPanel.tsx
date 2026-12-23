import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import type { NotetakerSource } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import MeetingsTable from '../console/MeetingsTable';
import ScheduleDialog, { type NotetakerPrefillLink } from '../console/ScheduleDialog';
import { useTranslation } from '../i18n';

export interface LinkedMeetingsPanelProps {
  source: NotetakerSource;
  /** The record the meetings are about; a new one is sent about it too. */
  link: NotetakerPrefillLink;
  /** Where the console's meetings open: `${basePath}/:id`. */
  basePath?: string;
  /** The meeting's own link, prefilled in the form (an onboarding meeting's Meet link). */
  meetingUrl?: string;
  /** The title the form opens with. */
  title?: string;
  /** Why it cannot be sent, if it cannot (the button is then disabled and this shown). */
  blockedReason?: string | null;
  heading: string;
  hint?: string;
}

/** The meetings the note taker recorded about one record, and Send note taker for a new one about it. */
export default function LinkedMeetingsPanel({ source, link, basePath = '/notetaker', meetingUrl, title, blockedReason, heading, hint }: Readonly<LinkedMeetingsPanelProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refetchRef = useRef<(() => void) | null>(null);
  const [sending, setSending] = useState(false);
  return (
    <Stack spacing={1.5} data-testid="notetaker-linked">
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1 }}>
        <div>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 'fontWeightBold' }}>
            {heading}
          </Typography>
          {hint && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {hint}
            </Typography>
          )}
        </div>
        <DuncitButton variant="contained" startIcon={<AddIcon />} disabled={!!blockedReason} onClick={() => setSending(true)} data-testid="notetaker-send">
          {t('notetaker.linked.send')}
        </DuncitButton>
      </Stack>
      {blockedReason && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} role="note">
          {blockedReason}
        </Typography>
      )}
      <MeetingsTable source={source} linkEntityId={link.entity_id} tableId={`notetaker.${source}.linked`} onOpen={(row) => navigate(`${basePath}/${row.id}`)} refetchRef={refetchRef} />
      {sending && (
        <ScheduleDialog
          source={source}
          open
          when="now"
          link={link}
          meetingUrl={meetingUrl}
          title={title ?? link.label}
          onClose={() => setSending(false)}
          onScheduled={() => refetchRef.current?.()}
        />
      )}
    </Stack>
  );
}
