import { FormDialog } from '@/components/email-templates/FormDialog';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaResolveLogForm, WaResolveLogForm } from '@/forms/wa-resolve-log';
import { CrmAppWaResolveLogsDocument } from '@/graphql/waOps';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

interface Props {
  ids: readonly string[];
  onClose: () => void;
  /** How many open logs were marked. */
  onResolved: (count: number) => void;
}

/** Mark the ticked logs, or the open one, as handled, with a note for the next person. */
export function ResolveLogsDialog({ ids, onClose, onResolved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaLogs');
  const form = useWaResolveLogForm(async ({ note }) => {
    await run('resolve', async () => {
      const { waResolveGatewayLogs } = await gqlRequest(CrmAppWaResolveLogsDocument, {
        ids: [...ids],
        note: note || null,
      });
      onResolved(waResolveGatewayLogs);
    });
  });
  return (
    <FormDialog
      open
      title={t('crmWaGen.logs.resolveTitle', { count: ids.length })}
      submitLabel={t('crmWaGen.logs.resolveMany', { count: ids.length })}
      cancelLabel={t('shell.common.cancel')}
      busy={busy !== null}
      error={error}
      onSubmit={form.submit}
      onCancel={onClose}
      testID="wa-resolve"
    >
      <WaResolveLogForm control={form.control} />
    </FormDialog>
  );
}
