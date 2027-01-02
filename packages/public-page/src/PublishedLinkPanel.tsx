import { Box, Stack, TextField, useMediaQuery, useTheme } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import QrCode2Rounded from '@mui/icons-material/QrCode2Rounded';
import TableRestaurantRounded from '@mui/icons-material/TableRestaurantRounded';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { PublicPageLink } from '@duncit/utils';
import { PublishedLinkPhone } from './PublishedLinkPhone';

export interface PublishedLinkProps {
  link: PublicPageLink;
  title: string;
  posterLoading: boolean;
  onCopy: () => void;
  onDownloadQr: () => void;
  onDownloadPoster: () => void;
  /** Venues only: the table label. Absent for a host page, which has no tables. */
  tableLabelLoading?: boolean;
  onDownloadTableLabel?: () => void;
  /** Phone only: present where the browser can open its share sheet. */
  onShare?: () => void;
}

/** The QR is a print target first; this size keeps it scannable off a phone screen too. */
const QR_SIZE = 168;

/**
 * The published link, its QR, and what an owner does with them. On a phone this
 * draws the QR, link, Share, Copy and Open only; the downloads are
 * PublishedLinkRows, in the card underneath.
 */
export function PublishedLinkPanel(props: Readonly<PublishedLinkProps>) {
  const {
    link,
    title,
    posterLoading,
    onCopy,
    onDownloadQr,
    onDownloadPoster,
    tableLabelLoading,
    onDownloadTableLabel,
  } = props;
  const { t } = useTranslation();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });

  const qr = (
    <Box
      component="img"
      src={link.qr_data_url}
      alt={t('publicPage.link.qrAlt', { vars: { name: title } })}
      data-testid="public-page-qr"
      sx={{
        width: QR_SIZE,
        height: QR_SIZE,
        alignSelf: { xs: 'center', sm: 'flex-start' },
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radii.xs}px`,
        bgcolor: 'common.white',
        p: 1,
      }}
    />
  );
  if (phone) return <PublishedLinkPhone {...props} qr={qr} />;

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} data-testid="public-page-link-panel">
      {qr}
      <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
        <TextField
          label={t('publicPage.link.label')}
          value={link.url}
          size="small"
          fullWidth
          slotProps={{
            htmlInput: { readOnly: true, 'data-testid': 'public-page-link' },
          }}
        />
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
          <DuncitButton
            variant="contained"
            startIcon={<ContentCopyRounded />}
            onClick={onCopy}
            data-testid="public-page-copy-link"
          >
            {t('publicPage.link.copy')}
          </DuncitButton>
          <DuncitButton
            variant="outlined"
            startIcon={<OpenInNewRounded />}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="public-page-open-link"
          >
            {t('publicPage.link.open')}
          </DuncitButton>
          <DuncitButton
            variant="outlined"
            startIcon={<QrCode2Rounded />}
            onClick={onDownloadQr}
            data-testid="public-page-download-qr"
          >
            {t('publicPage.link.downloadQr')}
          </DuncitButton>
          <DuncitButton
            variant="outlined"
            startIcon={<PictureAsPdfRounded />}
            onClick={onDownloadPoster}
            loading={posterLoading}
            data-testid="public-page-download-poster"
          >
            {posterLoading
              ? t('publicPage.link.preparingPoster')
              : t('publicPage.link.downloadPoster')}
          </DuncitButton>
          {onDownloadTableLabel && (
            <DuncitButton
              variant="outlined"
              startIcon={<TableRestaurantRounded />}
              onClick={onDownloadTableLabel}
              loading={tableLabelLoading}
              data-testid="public-page-download-table-label"
            >
              {tableLabelLoading
                ? t('publicPage.link.preparingTableLabel')
                : t('publicPage.link.downloadTableLabel')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </Stack>
  );
}
