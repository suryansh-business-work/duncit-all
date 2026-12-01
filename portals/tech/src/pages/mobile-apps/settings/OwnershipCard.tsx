import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm, notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { APPLY_MOBILE_OWNERSHIP, MOBILE_OWNERSHIP, type MobileOwnershipReport } from '../queries';

const REASON_KEY: Record<string, string> = {
  OTHER_IDENTIFIER: 'techMobile.ownershipOther',
  NO_IDENTIFIER: 'techMobile.ownershipUnknown',
};

function Report({ report }: Readonly<{ report: MobileOwnershipReport }>) {
  const { t } = useTranslation();
  const rows: [string, number][] = [
    ['techMobile.ownershipProvable', report.provable_builds],
    ['techMobile.ownershipAmbiguous', report.ambiguous_builds],
    ['techMobile.ownershipMismatched', report.mismatched_builds],
    ['techMobile.ownershipIssues', report.unowned_issues],
    ['techMobile.ownershipSigning', report.unowned_signing],
  ];
  return (
    <>
      {rows.map(([key, count]) => (
        <InfoRow key={key} variant="split" label={t(key)} value={String(count)} />
      ))}
      {report.needs_review.length > 0 && (
        <List dense disablePadding data-testid="ownership-review">
          {report.needs_review.map((record) => (
            <ListItem key={record.id} disableGutters>
              <ListItemText primary={record.label} secondary={t(REASON_KEY[record.reason])} />
            </ListItem>
          ))}
        </List>
      )}
    </>
  );
}

/**
 * Record ownership: the dry run of which old builds can be shown to be this
 * application's, and the step that writes it down for exactly those.
 */
export default function OwnershipCard() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data, error, refetch } = useQuery(MOBILE_OWNERSHIP, { fetchPolicy: 'network-only' });
  const [apply, { loading }] = useMutation(APPLY_MOBILE_OWNERSHIP);
  const report = data?.mobileOwnershipReport;

  const onApply = async () => {
    const ok = await confirm({
      title: t('techMobile.ownershipApply'),
      message: t('techMobile.ownershipConfirm'),
      confirmLabel: t('techMobile.ownershipApply'),
    });
    if (!ok) return;
    try {
      await apply();
      notifySuccess(t('techMobile.ownershipDone'));
      await refetch();
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };

  return (
    <Card data-testid="ownership-card">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="subtitle1" component="h2">
            {t('techMobile.ownershipTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('techMobile.ownershipHint')}
          </Typography>
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {report && <Report report={report} />}
          <Box>
            <DuncitButton variant="outlined" loading={loading} disabled={!report?.provable_builds} onClick={onApply}>
              {t('techMobile.ownershipApply')}
            </DuncitButton>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}
