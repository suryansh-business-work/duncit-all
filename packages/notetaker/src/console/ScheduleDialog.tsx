import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import type { NotetakerSource } from '@duncit/gql-types';
import { NotetakerScheduleForm, toNotetakerScheduleInput, type NotetakerScheduleFormValues, type NotetakerScheduleLink } from '../forms/notetaker-schedule';
import { useTranslation } from '../i18n';
import { SCHEDULE_NOTETAKER_MEETING } from '../operations';
import { useRun } from '../run';

/** The record a host page sends the bot about, with the name the form shows. */
export type NotetakerPrefillLink = NotetakerScheduleLink & { label: string };

export interface ScheduleDialogProps {
  source: NotetakerSource;
  open: boolean;
  /** Join now or Schedule: where the When choice starts. */
  when: 'now' | 'later';
  link?: NotetakerPrefillLink | null;
  meetingUrl?: string;
  title?: string;
  onClose: () => void;
  onScheduled: () => void;
}

/** The schedule form and the mutation behind it. */
export default function ScheduleDialog({ source, open, when, link, meetingUrl = '', title = '', onClose, onScheduled }: Readonly<ScheduleDialogProps>) {
  const { t } = useTranslation();
  const run = useRun();
  const [schedule, { loading }] = useMutation(SCHEDULE_NOTETAKER_MEETING);
  const initial = useMemo(() => ({ when, meeting_url: meetingUrl, title }), [when, meetingUrl, title]);

  const submit = async (values: NotetakerScheduleFormValues) => {
    const done = await run(() => schedule({ variables: { input: toNotetakerScheduleInput(values, source, link) } }), t('notetaker.toast.scheduled'));
    if (!done) return;
    onScheduled();
    onClose();
  };

  return <NotetakerScheduleForm open={open} initial={initial} aboutLabel={link?.label} submitting={loading} onClose={onClose} onSubmit={submit} />;
}
