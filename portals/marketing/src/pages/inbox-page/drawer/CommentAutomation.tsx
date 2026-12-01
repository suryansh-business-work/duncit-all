import { Link as RouterLink } from 'react-router';
import { Alert, Link, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { APPROVALS_PATH } from '../../../lib/routes';
import { PLATFORM_LABEL } from '../../social-accounts-page/copy';
import { AutomationChip, automationWhy } from '../CommentOutcome';
import { REMOVED_LABEL } from '../comment-copy';
import type { InboxComment } from '../queries';

/** That the comment is down: how, where, by whom and when. Nothing while it is up. */
export function RemovedNote({ comment }: Readonly<{ comment: InboxComment }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  if (!comment.removed_at || !comment.removed_how) return null;
  const vars = { what: t(REMOVED_LABEL[comment.removed_how]), network: t(PLATFORM_LABEL[comment.platform]), when: formatDateTime(comment.removed_at) };
  const note = comment.removed_by_name
    ? t('marketing.comments.removedNote', { vars: { ...vars, who: comment.removed_by_name } })
    : t('marketing.comments.removedNoteNoName', { vars });
  return (
    <Alert severity="info" data-testid="inbox-removed">
      {note}
    </Alert>
  );
}

/** What the automation did with it, why, and what it wrote; nothing when it has not looked. */
export default function CommentAutomation({ comment }: Readonly<{ comment: InboxComment }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const automation = comment.automation;
  if (!automation) return null;
  // A reply that went out is in the replies below; one that has not is only here.
  const draft = automation.state === 'DONE' ? '' : automation.text;
  return (
    <Stack spacing={0.5} data-testid="inbox-automation">
      <Typography variant="subtitle2">{t('marketing.comments.aiActionTitle')}</Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <AutomationChip automation={automation} t={t} />
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {automationWhy(automation, t)}
        </Typography>
      </Stack>
      {automation.due_at && <Typography variant="body2">{t('marketing.comments.scheduledFor', { vars: { when: formatDateTime(automation.due_at) } })}</Typography>}
      {draft && (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {t('marketing.comments.draftedReply', { vars: { text: draft } })}
        </Typography>
      )}
      {automation.run_id && (
        <Link component={RouterLink} to={APPROVALS_PATH} variant="body2">
          {t('marketing.comments.openApprovals')}
        </Link>
      )}
    </Stack>
  );
}
