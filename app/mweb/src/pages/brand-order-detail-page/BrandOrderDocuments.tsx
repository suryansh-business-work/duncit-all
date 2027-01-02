import { useState } from 'react';
import { ButtonBase, Divider, Stack, Typography } from '@mui/material';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { SHIPMENT_DOCUMENTS, type ShipmentDocumentKind } from '@duncit/utils';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  busy: boolean;
  onDocument: (kind: ShipmentDocumentKind, mode: 'print' | 'download') => void;
}

const NAME_KEYS: Readonly<Record<ShipmentDocumentKind, string>> = {
  LABEL: 'mweb.brandOrders.documentLabel',
  INVOICE: 'mweb.brandOrders.documentInvoice',
  MANIFEST: 'mweb.brandOrders.documentManifest',
};

/** The shipping label, GST invoice and pickup manifest — one row opens them, each
 * printed in place or saved as a PDF. Native twin: components/brand-orders/BrandOrderDocuments. */
export default function BrandOrderDocuments({ busy, onDocument }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The sheet closes first, so the print dialog and the outcome are not under it.
  const pick = (kind: ShipmentDocumentKind, mode: 'print' | 'download') => {
    setOpen(false);
    onDocument(kind, mode);
  };
  return (
    <>
      <ButtonBase
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-testid="brand-order-documents"
        sx={{ width: '100%', minHeight: 52, gap: 1.5, textAlign: 'left', borderTop: 1, borderBottom: 1, borderColor: 'divider' }}
      >
        <DescriptionRoundedIcon fontSize="small" color="primary" />
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('mweb.brandOrders.documents')}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('mweb.brandOrders.documentsHint')}</Typography>
        </Stack>
        <ChevronRightRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
      </ButtonBase>
      <ResponsiveDialog open={open} onClose={() => setOpen(false)} title={t('mweb.brandOrders.documents')} maxWidth="xs" testId="brand-order-documents-sheet">
        <Stack divider={<Divider />}>
          {SHIPMENT_DOCUMENTS.map((doc) => (
            <Stack key={doc.kind} direction="row" sx={{ alignItems: 'center', gap: 1.5, minHeight: 56 }}>
              <DescriptionRoundedIcon fontSize="small" color="primary" />
              <Typography sx={{ flex: 1, fontWeight: 700 }}>{t(NAME_KEYS[doc.kind])}</Typography>
              <DuncitIconButton aria-label={t(doc.printKey)} disabled={busy} onClick={() => pick(doc.kind, 'print')} data-testid={`brand-order-print-${doc.kind}`}>
                <PrintRoundedIcon fontSize="small" />
              </DuncitIconButton>
              <DuncitIconButton aria-label={t(doc.downloadKey)} disabled={busy} onClick={() => pick(doc.kind, 'download')} data-testid={`brand-order-download-${doc.kind}`}>
                <DownloadRoundedIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
          ))}
        </Stack>
      </ResponsiveDialog>
    </>
  );
}
