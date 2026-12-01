import { Stack } from '@mui/material';
import { CodeBlock, DetailsDrawer, SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import Facts from '../../security/Facts';
import { timeOf } from '../../security/labels';
import { ACTOR_KEY, ENVIRONMENT_KEY, RESULT_COLOR, RESULT_KEY, labelOf } from '../shared/labels';
import SessionTimeline from './SessionTimeline';
import { LOG_KEY, hasData, prettyJson } from './labels';
import type { LogEvent } from './queries';

interface Props {
  event: LogEvent;
  onClose: () => void;
}

/** One line of a log in full, with the session it belongs to. */
export default function LogDrawer({ event, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DetailsDrawer open title={event.type} subtitle={timeOf(event.at)} closeLabel={t('shell.common.close')} onClose={onClose}>
      <Stack spacing={2}>
        <SectionCard title={t('simulatorAdmin.logs.detailTitle')}>
          <Facts
            items={[
              { label: t('simulatorAdmin.logs.log'), value: labelOf(LOG_KEY, event.category, t) },
              { label: t('simulatorAdmin.logs.result'), value: <StatusChip status={event.result} colorMap={RESULT_COLOR} label={labelOf(RESULT_KEY, event.result, t)} /> },
              { label: t('simulatorAdmin.logs.actor'), value: event.actor_name },
              { label: t('simulatorAdmin.logs.actorKind'), value: labelOf(ACTOR_KEY, event.actor_kind, t) },
              { label: t('simulatorAdmin.logs.actorId'), value: event.actor_id, mono: true, wide: true },
              { label: t('simulatorAdmin.common.application'), value: event.application_key },
              { label: t('simulatorAdmin.common.environment'), value: labelOf(ENVIRONMENT_KEY, event.environment, t) },
              { label: t('simulatorAdmin.logs.device'), value: event.device_name },
              { label: t('simulatorAdmin.logs.operation'), value: event.operation, mono: true },
              { label: t('simulatorAdmin.logs.duration'), value: String(event.duration_ms) },
              { label: t('simulatorAdmin.logs.errorCode'), value: event.error_code, mono: true },
              { label: t('simulatorAdmin.logs.message'), value: event.message, wide: true },
              { label: t('simulatorAdmin.logs.sessionId'), value: event.session_id, mono: true, wide: true },
              { label: t('simulatorAdmin.logs.correlationId'), value: event.correlation_id, mono: true, wide: true },
              { label: t('simulatorAdmin.logs.accountId'), value: event.account_id, mono: true, wide: true },
              { label: t('simulatorAdmin.logs.recordingId'), value: event.recording_id, mono: true, wide: true },
              { label: t('simulatorAdmin.logs.projectId'), value: event.project_id, mono: true, wide: true },
              { label: t('simulatorAdmin.logs.chain'), value: event.chain_seq ? String(event.chain_seq) : t('simulatorAdmin.logs.notChained') },
            ]}
          />
        </SectionCard>
        {hasData(event.data_json) && (
          <SectionCard title={t('simulatorAdmin.logs.data')}>
            <CodeBlock code={prettyJson(event.data_json)} />
          </SectionCard>
        )}
        {event.session_id && <SessionTimeline sessionId={event.session_id} eventId={event.id} />}
      </Stack>
    </DetailsDrawer>
  );
}
