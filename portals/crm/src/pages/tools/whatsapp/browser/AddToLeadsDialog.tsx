import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Typography } from '@mui/material';
import type { WaAddLeadsResult } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation, type Translate } from '@duncit/shell';
import type { WaSelection } from '@duncit/utils';
import { useWaAction } from '../../../../components/wa-shared/useWaAction';
import { WA_LEAD_LISTS, type WaLeadListRow } from '../../../../components/wa-shared/waOps.gql';
import { WaAddLeadsForm, type WaAddLeadsFormValues } from '../../../../forms/wa-add-leads';
import { WA_ADD_CONTACTS_TO_LEADS } from './browser.gql';

interface AddVariables {
  input: { selection: WaSelection; tags: string[]; list_id: string | null };
}

interface Props {
  /** Who to add; read when the form is sent. */
  selection: () => WaSelection;
  /** How many people that is. */
  count: number;
  onClose: () => void;
  onAdded: () => void;
}

/** What happened, one line per count that is not zero. */
function resultLines(t: Translate, result: WaAddLeadsResult): string[] {
  const lines: [number, string][] = [
    [result.added, t('crmWaGen.add.added', { count: result.added })],
    [result.already_leads, t('crmWaGen.add.already', { count: result.already_leads })],
    [result.skipped_hidden, t('crmWaGen.add.hidden', { count: result.skipped_hidden })],
    [result.skipped_invalid, t('crmWaGen.add.invalid', { count: result.skipped_invalid })],
  ];
  return lines.filter(([count]) => count > 0).map(([, line]) => line);
}

function ResultSummary({ result }: Readonly<{ result: WaAddLeadsResult }>) {
  const { t } = useTranslation();
  const lines = resultLines(t, result);
  return (
    <Alert severity={result.added > 0 ? 'success' : 'info'} data-testid="wa-add-result">
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {result.added > 0 ? t('crmWaGen.add.resultTitle') : t('crmWaGen.add.noneAdded')}
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </Box>
    </Alert>
  );
}

/** Turn the selected people into leads, with tags and a manual list; then say what happened. */
export default function AddToLeadsDialog({ selection, count, onClose, onAdded }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, saving, error } = useWaAction('AddToLeadsDialog');
  const [result, setResult] = useState<WaAddLeadsResult | null>(null);
  const lists = useQuery<{ waLeadLists: WaLeadListRow[] }>(WA_LEAD_LISTS, { fetchPolicy: 'cache-and-network' });
  const [add] = useMutation<{ waAddContactsToLeads: WaAddLeadsResult }, AddVariables>(WA_ADD_CONTACTS_TO_LEADS);
  const manual = (lists.data?.waLeadLists ?? []).filter((list) => list.kind === 'MANUAL');

  const submit = (values: WaAddLeadsFormValues) =>
    run('add', async () => {
      const { data } = await add({ variables: { input: { selection: selection(), tags: values.tags, list_id: values.list_id || null } } });
      setResult(data?.waAddContactsToLeads ?? null);
      onAdded();
    });

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="wa-add-title">
      <DialogTitle id="wa-add-title">{result ? t('crmWaGen.add.resultTitle') : t('crmWaGen.add.title', { count })}</DialogTitle>
      <DialogContent>
        {result ? (
          <ResultSummary result={result} />
        ) : (
          <>
            <DialogContentText sx={{ mb: 2 }}>{t('crmWaGen.add.intro')}</DialogContentText>
            <WaAddLeadsForm
              lists={manual}
              listsFailed={!!lists.error}
              busy={saving}
              error={error}
              onSubmit={(values) => fireAndForget(submit(values), logs.portal.crm, 'AddToLeadsDialog', 'submit')}
              onCancel={onClose}
            />
          </>
        )}
      </DialogContent>
      {result ? (
        <DialogActions>
          <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
          <DuncitButton variant="contained" component={RouterLink} to="/user-leads">
            {t('crmWaGen.add.openLeads')}
          </DuncitButton>
        </DialogActions>
      ) : null}
    </Dialog>
  );
}
