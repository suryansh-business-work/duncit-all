import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { downloadBase64File } from '@duncit/utils';
import { runAction } from '../../../lib/run-action';
import { MY_PAYSLIP_PDF, type MyPayslipPdfData, type MyPayslipPdfVars, type PayslipDetail } from '../queries';

/** Fetches the payslip PDF the server renders and saves it as payslip-YYYY-MM.pdf. */
export default function PayslipDownloadButton({ payslip }: Readonly<{ payslip: Pick<PayslipDetail, 'id' | 'month'> }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    await runAction(
      async () => {
        const { data } = await client.query<MyPayslipPdfData, MyPayslipPdfVars>({
          query: MY_PAYSLIP_PDF,
          variables: { id: payslip.id },
          fetchPolicy: 'network-only',
        });
        const base64 = data?.myPayslipPdfBase64;
        if (!base64) throw new Error('myPayslipPdfBase64 returned no document');
        downloadBase64File(base64, `payslip-${payslip.month}.pdf`, 'application/pdf');
      },
      {
        where: 'PayslipDetailPage',
        action: 'myPayslipPdfBase64',
        success: t('employeeSelf.payslip.downloaded'),
        failure: t('employeeSelf.payslip.downloadFailed'),
      },
    );
    setBusy(false);
  };

  return (
    <DuncitButton variant="contained" startIcon={<DownloadIcon />} loading={busy} onClick={download} data-testid="payslip-download">
      {busy ? t('employeeSelf.payslip.downloading') : t('employeeSelf.payslip.download')}
    </DuncitButton>
  );
}
