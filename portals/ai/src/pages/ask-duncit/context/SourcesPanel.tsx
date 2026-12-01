import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Link, Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { AskDuncitContextSourcesForm, type AskDuncitContextSourcesValues } from '../../../forms/ask-duncit-context-sources';
import { ASK_DUNCIT_CONTEXT, UPDATE_ASK_DUNCIT_CONTEXT } from '../shared/accessQueries';
import { CONTEXT_SOURCE_KEYS, type ContextSources } from '../shared/accessTypes';

const NUMBERS = ['likely_tool_count', 'knowledge_passages', 'max_context_chars'] as const;

/** Only what the form edits — the stored object also carries Apollo's own fields. */
const valuesOf = (sources: ContextSources): AskDuncitContextSourcesValues =>
  Object.fromEntries([...CONTEXT_SOURCE_KEYS, ...NUMBERS].map((key) => [key, sources[key]])) as AskDuncitContextSourcesValues;

/** The switches and sizes of the assistant's context, with where the rest of the prompt is edited. */
export default function SourcesPanel() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ askDuncitSettings: { context: ContextSources } }>(ASK_DUNCIT_CONTEXT, { fetchPolicy: 'cache-and-network' });
  const [save, saving] = useMutation(UPDATE_ASK_DUNCIT_CONTEXT);
  const sources = data?.askDuncitSettings.context;
  const initialValues = useMemo(() => (sources ? valuesOf(sources) : null), [sources]);
  const links = [
    { to: '/ask-duncit/prompts', label: t('ai.askDuncit.context.linkPrompts') },
    { to: '/ask-duncit/control-center', label: t('ai.askDuncit.context.linkControl') },
    { to: '/ask-duncit/users', label: t('ai.askDuncit.context.linkUsers') },
    { to: '/ask-duncit/knowledge', label: t('ai.askDuncit.context.linkKnowledge') },
  ];

  const onSubmit = async (values: AskDuncitContextSourcesValues) => {
    try {
      await save({ variables: { input: values } });
      await refetch();
      notifySuccess(t('ai.askDuncit.saved'));
    } catch (error_) {
      notifyError(parseApiError(error_) || t('ai.askDuncit.saveFailed'));
    }
  };

  return (
    <Stack sx={{ gap: 2 }}>
      <Alert severity="info">
        <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 1.5 }}>
          <span>{t('ai.askDuncit.context.alsoFrom')}</span>
          {links.map((link) => (
            <Link key={link.to} component={RouterLink} to={link.to}>
              {link.label}
            </Link>
          ))}
        </Stack>
      </Alert>
      <QueryGuard loading={loading && !sources} error={error} errorText={t('ai.askDuncit.loadFailed')} spinnerSx={{ py: 6 }}>
        {() => (initialValues ? <AskDuncitContextSourcesForm initialValues={initialValues} submitting={saving.loading} onSubmit={onSubmit} /> : null)}
      </QueryGuard>
    </Stack>
  );
}
