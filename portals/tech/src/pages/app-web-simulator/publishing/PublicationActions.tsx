import type { ReactNode } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import PublishIcon from '@mui/icons-material/Publish';
import SendIcon from '@mui/icons-material/Send';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/table';
import { useSimulatorAccess } from '../shared/access';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { ReviewFormBody } from '../studio/review';
import { PUBLISHABLE, SUBMITTABLE } from './labels';
import { PUBLISH_VIDEO, REVIEW_PUBLICATION, SUBMIT_PUBLICATION, UNPUBLISH_VIDEO, type PublicationDetail } from './queries';

interface Props {
  publication: PublicationDetail;
  /** Whether everything the server checks is right. */
  ready: boolean;
  /** Reads this publication again, its readiness with it, and the list. */
  reload: () => Promise<void>;
}

/** What sending it out means: in front of members, or a draft on Marketing's desk. */
function outWords(target: string, title: string, t: Translate) {
  if (target === 'SOCIAL') {
    return {
      action: t('simulatorStudio.publish.handOver'),
      title: t('simulatorStudio.publish.handOverTitle'),
      message: t('simulatorStudio.publish.handOverMessage', { vars: { title } }),
      done: t('simulatorStudio.publish.handedOverDone'),
    };
  }
  return {
    action: t('simulatorStudio.publish.publish'),
    title: t('simulatorStudio.publish.publishTitle'),
    message: t('simulatorStudio.publish.publishMessage', { vars: { title } }),
    done: t('simulatorStudio.publish.publishedDone'),
  };
}

/** The next thing that can happen to a publication, for whoever may do it. The server decides each again. */
export default function PublicationActions({ publication, ready, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { can } = useSimulatorAccess();
  const { busy, run } = useSimulatorAction('SimulatorPublication');
  const [submit] = useMutation(SUBMIT_PUBLICATION);
  const [review] = useMutation(REVIEW_PUBLICATION);
  const [publish] = useMutation(PUBLISH_VIDEO);
  const [unpublish] = useMutation(UNPUBLISH_VIDEO);
  const { id, title, status } = publication;
  const out = outWords(publication.target, title, t);
  const canPublish = can('simulator.video.publish');
  const options = { variables: { id } };

  // A refusal reads it again too: it is often refused because somebody else acted first.
  const act = async (operation: string, work: () => Promise<unknown>, done: string) => {
    await run(operation, work, done);
    await reload();
  };
  const decide = (approve: boolean, note: string) =>
    act(
      'review',
      () => review({ variables: { id, input: { decision: approve ? 'APPROVED' : 'REJECTED', note } } }),
      approve ? t('simulatorStudio.publish.approvedDone') : t('simulatorStudio.publish.rejectedDone'),
    );
  const sendOut = async () => {
    const agreed = await confirm({ title: out.title, message: out.message, confirmLabel: out.action });
    if (agreed) await act('publish', () => publish(options), out.done);
  };
  const takeDown = async () => {
    const agreed = await confirm({
      title: t('simulatorStudio.publish.unpublishTitle'),
      message: t('simulatorStudio.publish.unpublishMessage', { vars: { title } }),
      confirmLabel: t('simulatorStudio.publish.unpublish'),
      destructive: true,
    });
    if (agreed) await act('unpublish', () => unpublish(options), t('simulatorStudio.publish.unpublishedDone'));
  };

  let next: ReactNode = null;
  if (SUBMITTABLE.has(status)) {
    next = (
      <DuncitButton
        variant="contained"
        startIcon={<SendIcon />}
        disabled={!ready}
        loading={busy}
        onClick={() => act('submit', () => submit(options), t('simulatorStudio.publish.submitted'))}
      >
        {t('simulatorStudio.publish.submit')}
      </DuncitButton>
    );
  } else if (canPublish && status === 'IN_REVIEW') {
    next = (
      <SectionCard title={t('simulatorStudio.publish.review')} subtitle={t('simulatorStudio.publish.reviewHint')}>
        <ReviewFormBody busy={busy} onDecide={decide} />
      </SectionCard>
    );
  } else if (canPublish && PUBLISHABLE.has(status)) {
    next = (
      <DuncitButton variant="contained" startIcon={<PublishIcon />} disabled={!ready} loading={busy} onClick={sendOut}>
        {out.action}
      </DuncitButton>
    );
  } else if (canPublish && status === 'PUBLISHED') {
    next = (
      <DuncitButton variant="outlined" color="error" startIcon={<VisibilityOffIcon />} loading={busy} onClick={takeDown}>
        {t('simulatorStudio.publish.unpublish')}
      </DuncitButton>
    );
  }
  return <Stack sx={{ alignItems: 'flex-start' }}>{next}</Stack>;
}
