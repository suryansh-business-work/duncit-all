import { useState } from 'react';

import { ActionSheet } from '@/components/ActionSheet';
import { DuncitButton } from '@/components/DuncitButton';
import type { StrategicAction } from '@/features/strategic/useStrategicAction';
import { useTranslation } from '@/hooks/useTranslation';
import { shareBase64File } from '@/services/files';

type Format = 'PDF' | 'XLSX';

interface ReportFile {
  filename: string;
  mime_type: string;
  base64: string;
  count: number;
  total: number;
}

interface Props {
  /** Where it says what came of it. */
  action: StrategicAction;
  /** Makes the report at the server. */
  read: (format: Format) => Promise<ReportFile>;
}

/** The list as a PDF or an Excel sheet, handed to the phone's share sheet. It is made for this person; no link to it exists. */
export function ExportButton({ action, read }: Readonly<Props>) {
  const { t } = useTranslation();
  const [choosing, setChoosing] = useState(false);
  const save = (format: Format) =>
    action.act('export', async () => {
      const { base64, filename, mime_type, count, total } = await read(format);
      const shared = await shareBase64File(base64, filename, mime_type);
      return shared
        ? { message: t('strategic.actions.exported', { vars: { count, total } }), tone: 'success' }
        : { message: t('crmApp.listTools.cannotShare'), tone: 'warning' };
    });
  return (
    <>
      <DuncitButton
        label={t('strategic.actions.export')}
        size="sm"
        variant="outline"
        disabled={action.busy !== null}
        loading={action.busy === 'export'}
        onPress={() => setChoosing(true)}
        testID="strategic-export"
      />
      <ActionSheet
        open={choosing}
        title={t('strategic.actions.export')}
        actions={[
          {
            key: 'pdf',
            label: t('strategic.actions.exportPdf'),
            icon: 'picture-as-pdf',
            onPress: () => save('PDF'),
          },
          {
            key: 'xlsx',
            label: t('strategic.actions.exportXlsx'),
            icon: 'table-chart',
            onPress: () => save('XLSX'),
          },
        ]}
        onClose={() => setChoosing(false)}
        testID="strategic-export-sheet"
      />
    </>
  );
}
