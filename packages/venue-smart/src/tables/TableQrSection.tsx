import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import PrintIcon from '@mui/icons-material/Print';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useFloorCopy } from '../common/copy';
import { useReread } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { printQr } from './printQr';
import { WEB_ROTATE_TABLE_QR, WEB_TABLE_QR } from './tables.documents';

interface Props {
  tableId: string;
  label: string;
  /** The table's QR code (qr_token); a new QR changes it. */
  code: string;
  /** A new QR was made: the page reads the table again for its new code. */
  onRotated: () => void;
}

/**
 * The table's QR sticker: the picture guests scan to open the menu with this
 * table filled in, its code, Download and Print, and "New QR" for a lost or
 * copied sticker (after a confirm, since printed stickers stop working).
 */
export default function TableQrSection({ tableId, label, code, onRotated }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const confirm = useConfirm();
  const { data, error, refetch } = useQuery(WEB_TABLE_QR, { variables: { id: tableId }, fetchPolicy: 'network-only' });
  const [rotate] = useMutation(WEB_ROTATE_TABLE_QR);
  const action = useSmartAction(t, 'venueSmartFloor.qr.rotateFailed', 'rotateTableQr');
  const qr = data?.venueTableQrCode;
  const alt = t('venueSmartFloor.qr.qrAlt', { vars: { name: label } });
  const renew = async () => {
    const ok = await confirm({
      title: t('venueSmartFloor.qr.rotateTitle'),
      message: t('venueSmartFloor.qr.rotateBody'),
      confirmLabel: t('venueSmartFloor.qr.rotateConfirm'),
      cancelLabel: t('venueSmartFloor.form.cancel'),
      destructive: true,
    });
    if (!ok || !(await action.run(() => rotate({ variables: { id: tableId } })))) return;
    reread(refetch, 'reloadTableQr')();
    onRotated();
  };
  return (
    <Card variant="outlined" data-testid="table-qr">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartFloor.qr.heading')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('venueSmartFloor.qr.hint')}
          </Typography>
          {qr ? (
            <Box component="img" src={qr.qr_data_url} alt={alt} sx={{ width: 200, height: 200, alignSelf: 'flex-start' }} data-testid="table-qr-picture" />
          ) : null}
          {error && !qr ? (
            <Alert severity="error" data-testid="table-qr-failed">
              {t('venueSmartFloor.qr.loadFailed')}
            </Alert>
          ) : null}
          <Typography variant="body2">
            {t('venueSmartFloor.qr.code')}: <Box component="span" sx={{ fontFamily: 'monospace' }}>{code}</Box>
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            {qr ? (
              <>
                <DuncitButton component="a" href={qr.qr_data_url} download={`${label}-qr.png`} startIcon={<DownloadIcon />} data-testid="table-qr-download">
                  {t('venueSmartWebFloor.qr.download')}
                </DuncitButton>
                <DuncitButton startIcon={<PrintIcon />} onClick={() => printQr(qr.qr_data_url, alt)} data-testid="table-qr-print">
                  {t('venueSmartWebFloor.qr.print')}
                </DuncitButton>
              </>
            ) : null}
            <DuncitButton color="warning" startIcon={<QrCode2Icon />} disabled={action.busy} onClick={renew} data-testid="table-qr-rotate">
              {t('venueSmartFloor.qr.rotate')}
            </DuncitButton>
          </Stack>
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="table-qr-rotate-failed">
              {action.error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
