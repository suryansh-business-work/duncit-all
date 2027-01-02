import { Typography } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader } from '@duncit/ui';
import { logCopy } from './logCopy';
import type { PaymentShop } from './queries';

interface Props {
  shop?: PaymentShop;
  exporting: boolean;
  onExportPdf: () => void;
}

/** The page heading, the line saying what the page shows, and the Export PDF button. */
export default function PaymentLogsHeader({ shop, exporting, onExportPdf }: Readonly<Props>) {
  const { t } = useTranslation();
  const { title, subtitle } = logCopy(t, shop);

  return (
    <>
      <PageHeader
        icon={<ReceiptLongIcon color="primary" />}
        title={title}
        titleWeight={700}
        actions={
          <DuncitButton
            variant="outlined"
            size="small"
            startIcon={<PictureAsPdfIcon />}
            loading={exporting}
            onClick={onExportPdf}
            data-testid="finance-payments-export-pdf"
          >
            {t('finance.payment.exportPdf')}
          </DuncitButton>
        }
        sx={{ mb: 1 }}
      />
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
        {subtitle}
      </Typography>
    </>
  );
}
