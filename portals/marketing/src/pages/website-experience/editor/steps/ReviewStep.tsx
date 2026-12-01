import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { WebsiteExperienceValidation } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import ConflictList from '../../conflicts/ConflictList';
import type { StepKey } from '../../errors';
import IssueList from '../../issues/IssueList';
import type { ValidationData } from '../../queries';
import type { ExperienceSystem } from '../../system';

interface Props {
  system: ExperienceSystem;
  recordId?: string;
  /** The record as it would be saved. */
  toInput: () => unknown;
  onFix: (step: StepKey) => void;
  /** The record in a few lines. */
  summary: ReactNode;
}

/** What the server found, or that it found nothing. */
function Findings({ validation, onFix }: Readonly<{ validation: WebsiteExperienceValidation; onFix: (step: StepKey) => void }>) {
  const { t } = useTranslation();
  const { issues, conflicts } = validation;
  return (
    <Stack spacing={1.5} data-testid="review-findings">
      {issues.length === 0 && conflicts.length === 0 && <Alert severity="success">{t('marketing.websiteExperience.review.ready')}</Alert>}
      {issues.length > 0 && (
        <Alert severity="error">
          <Stack spacing={1}>
            <span>{t('marketing.websiteExperience.review.issues')}</span>
            <IssueList issues={issues} onFix={onFix} />
          </Stack>
        </Alert>
      )}
      {conflicts.length > 0 && <ConflictList conflicts={conflicts} />}
    </Stack>
  );
}

/** The last look: the record in a few lines, every mistake, and everything it would meet on the websites. */
export default function ReviewStep({ system, recordId, toInput, onFix, summary }: Readonly<Props>) {
  const { t } = useTranslation();
  const [check, { data, loading, error }] = useLazyQuery<ValidationData>(system.documents.validate, { fetchPolicy: 'no-cache', notifyOnNetworkStatusChange: true });
  // The work as it stands when the check is asked for: a change of it does not ask again.
  const inputNow = useRef(toInput);
  useEffect(() => {
    inputNow.current = toInput;
  }, [toInput]);

  const ask = useCallback(() => {
    fireAndForget(check({ variables: { id: recordId ?? null, input: inputNow.current() } }), logs.portal.marketing, system.id, 'validate');
  }, [check, recordId, system]);
  // Once as the step opens, and again when the person asks.
  useEffect(ask, [ask]);

  const validation = data?.validation;
  return (
    <Stack spacing={2}>
      <SectionCard title={t('marketing.websiteExperience.review.summary')}>{summary}</SectionCard>
      <SectionCard
        title={t('marketing.websiteExperience.review.title')}
        action={
          <DuncitButton size="small" startIcon={<RefreshIcon />} disabled={loading} onClick={ask}>
            {t('marketing.websiteExperience.review.again')}
          </DuncitButton>
        }
      >
        {loading && <LinearProgress aria-label={t('marketing.websiteExperience.review.checking')} />}
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {validation && !loading && <Findings validation={validation} onFix={onFix} />}
      </SectionCard>
    </Stack>
  );
}
