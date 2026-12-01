import { useWatch, type Control } from 'react-hook-form';
import { Alert, Grid, Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { CATEGORY_LABEL, SEVERITY_LABEL, enumOptions } from '../../social-accounts-page/copy';
import { ACTION_LABEL, CATEGORIES } from '../comment-copy';
import type { CommentAccount } from '../queries';
import { FLAGGED_ACTIONS, NEGATIVE_ACTIONS, POSITIVE_ACTIONS, REPLY_SOURCES, SEVERITIES, type CommentSettingsFormValues } from './comment-settings.types';

type FormControl = Control<CommentSettingsFormValues, unknown, CommentSettingsFormValues>;

interface SectionProps {
  control: FormControl;
  disabled: boolean;
}

const SOURCE_LABEL = { AI: 'marketing.comments.sourceAi', TEMPLATE: 'marketing.comments.sourceTemplate' } as const;

/** The master switch, the accounts it works for (and which of them lack a permission), and how far back it looks. */
export function SwitchSection({ control, disabled, accounts }: Readonly<SectionProps & { accounts: readonly CommentAccount[] }>) {
  const { t } = useTranslation();
  const limited = accounts.flatMap((account) => {
    const limits = [
      ...(account.comment_reply_missing_permission ? [t('marketing.comments.accountCannotReply')] : []),
      ...(account.comment_removal_missing_permission ? [t('marketing.comments.accountCannotRemove')] : []),
    ];
    return limits.length > 0 ? [t('marketing.comments.accountLimits', { vars: { account: account.name, limits: limits.join(', ') } })] : [];
  });
  return (
    <SectionCard title={t('marketing.comments.sectionSwitch')} subtitle={t('marketing.comments.sectionSwitchBody')}>
      <Stack spacing={2}>
        <RhfSwitch control={control} name="enabled" label={t('marketing.comments.enabled')} hint={t('marketing.comments.enabledHint')} disabled={disabled} />
        {limited.length > 0 && (
          <Alert severity="warning" data-testid="comment-settings-limited">
            {t('marketing.comments.accountsLimited', { vars: { accounts: limited.join('; ') } })}
          </Alert>
        )}
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 8 }}>
            <RhfSelect
              control={control}
              name="account_ids"
              label={t('marketing.comments.accounts')}
              hint={t('marketing.comments.accountsHint')}
              options={accounts.map((account) => ({ value: account.id, label: account.name }))}
              multiple
              disabled={disabled}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <RhfTextField control={control} name="max_age_hours" label={t('marketing.comments.maxAge')} hint={t('marketing.comments.maxAgeHint')} type="number" required disabled={disabled} />
          </Grid>
        </Grid>
      </Stack>
    </SectionCard>
  );
}

/** What happens to each kind of comment. */
export function RulesSection({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const rules = [
    { name: 'positive_action', label: t('marketing.comments.rulePositive'), hint: t('marketing.comments.rulePositiveHint'), actions: POSITIVE_ACTIONS },
    { name: 'neutral_action', label: t('marketing.comments.ruleNeutral'), hint: t('marketing.comments.ruleNeutralHint'), actions: POSITIVE_ACTIONS },
    { name: 'negative_action', label: t('marketing.comments.ruleNegative'), hint: t('marketing.comments.ruleNegativeHint'), actions: NEGATIVE_ACTIONS },
    { name: 'flagged_action', label: t('marketing.comments.ruleFlagged'), hint: t('marketing.comments.ruleFlaggedHint'), actions: FLAGGED_ACTIONS },
  ] as const;
  return (
    <SectionCard title={t('marketing.comments.sectionRules')} subtitle={t('marketing.comments.sectionRulesBody')}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        {rules.map((rule) => (
          <Grid key={rule.name} size={{ xs: 12, sm: 6 }}>
            <RhfSelect control={control} name={rule.name} label={rule.label} hint={rule.hint} options={rule.actions.map((value) => ({ value, label: t(ACTION_LABEL[value]) }))} disabled={disabled} />
          </Grid>
        ))}
      </Grid>
    </SectionCard>
  );
}

/** Which flagged comments are taken down, whether somebody says yes first, and how many a day. */
export function DeleteSection({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const [enabled, approval, flagged, negative] = useWatch({ control, name: ['enabled', 'delete_requires_approval', 'flagged_action', 'negative_action'] });
  const unattended = enabled && !approval && (flagged === 'DELETE' || negative === 'DELETE');
  return (
    <SectionCard title={t('marketing.comments.sectionDelete')} subtitle={t('marketing.comments.sectionDeleteBody')}>
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 8 }}>
            <RhfSelect
              control={control}
              name="delete_categories"
              label={t('marketing.comments.deleteCategories')}
              hint={t('marketing.comments.deleteCategoriesHint')}
              options={CATEGORIES.map((value) => ({ value, label: t(CATEGORY_LABEL[value]) }))}
              multiple
              disabled={disabled}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <RhfSelect control={control} name="delete_min_severity" label={t('marketing.comments.deleteSeverity')} hint={t('marketing.comments.deleteSeverityHint')} options={enumOptions(SEVERITIES, SEVERITY_LABEL, t)} disabled={disabled} />
          </Grid>
        </Grid>
        <RhfSwitch control={control} name="delete_requires_approval" label={t('marketing.comments.deleteApproval')} hint={t('marketing.comments.deleteApprovalHint')} disabled={disabled} />
        {unattended && (
          <Alert severity="warning" data-testid="comment-settings-unattended">
            {t('marketing.comments.deleteUnattended')}
          </Alert>
        )}
        <RhfTextField control={control} name="delete_daily_cap" label={t('marketing.comments.deleteCap')} hint={t('marketing.comments.deleteCapHint')} type="number" required disabled={disabled} />
      </Stack>
    </SectionCard>
  );
}

/** The saved replies of each sentiment that is answered, when saved replies answer. */
function SavedReplies({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const [source, positive, neutral, negative] = useWatch({ control, name: ['reply_source', 'positive_action', 'neutral_action', 'negative_action'] });
  if (source !== 'TEMPLATE') return null;
  const lists = [
    { name: 'positive_templates', label: t('marketing.comments.templatesPositive'), used: positive === 'REPLY' },
    { name: 'neutral_templates', label: t('marketing.comments.templatesNeutral'), used: neutral === 'REPLY' },
    { name: 'negative_templates', label: t('marketing.comments.templatesNegative'), used: negative === 'REPLY' },
  ] as const;
  return (
    <>
      {lists.filter((list) => list.used).map((list) => (
        <RhfTextField key={list.name} control={control} name={list.name} label={list.label} hint={t('marketing.comments.templatesHint')} multiline minRows={3} required disabled={disabled} />
      ))}
    </>
  );
}

/** Who writes a reply, whether somebody says yes first, and how often. */
export function ReplySection({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const number = (name: 'reply_delay_minutes' | 'reply_daily_cap' | 'reply_person_gap_hours', label: string, hint: string) => (
    <Grid size={{ xs: 12, sm: 4 }}>
      <RhfTextField control={control} name={name} label={label} hint={hint} type="number" required disabled={disabled} />
    </Grid>
  );
  return (
    <SectionCard title={t('marketing.comments.sectionReply')} subtitle={t('marketing.comments.sectionReplyBody')}>
      <Stack spacing={2} sx={{ pt: 1 }}>
        <RhfSelect control={control} name="reply_source" label={t('marketing.comments.replySource')} hint={t('marketing.comments.replySourceHint')} options={enumOptions(REPLY_SOURCES, SOURCE_LABEL, t)} disabled={disabled} />
        <SavedReplies control={control} disabled={disabled} />
        <RhfSwitch control={control} name="reply_requires_approval" label={t('marketing.comments.replyApproval')} hint={t('marketing.comments.replyApprovalHint')} disabled={disabled} />
        <Grid container spacing={2}>
          {number('reply_delay_minutes', t('marketing.comments.replyDelay'), t('marketing.comments.replyDelayHint'))}
          {number('reply_daily_cap', t('marketing.comments.replyCap'), t('marketing.comments.replyCapHint'))}
          {number('reply_person_gap_hours', t('marketing.comments.personGap'), t('marketing.comments.personGapHint'))}
        </Grid>
      </Stack>
    </SectionCard>
  );
}

/** The words that leave a comment to a person, whatever its sentiment. */
export function HoldSection({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.comments.sectionHold')} subtitle={t('marketing.comments.sectionHoldBody')}>
      <RhfTextField sx={{ mt: 1 }} control={control} name="hold_words" label={t('marketing.comments.holdWords')} hint={t('marketing.comments.holdWordsHint')} multiline minRows={2} disabled={disabled} />
    </SectionCard>
  );
}
