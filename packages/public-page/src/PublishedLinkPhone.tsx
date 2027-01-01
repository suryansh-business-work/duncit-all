import type { ReactNode } from 'react';
import { Box, Divider, Stack, Typography } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import TableRestaurantRounded from '@mui/icons-material/TableRestaurantRounded';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { ActionRow } from './ActionRow';
import type { PublishedLinkProps } from './PublishedLinkPanel';

/**
 * The published link on a phone: the QR first, then Share (where the browser
 * can), Copy and Open, and each download as its own row.
 */
export function PublishedLinkPhone(props: Readonly<PublishedLinkProps & { qr: ReactNode }>) {
  const {
    link,
    qr,
    posterLoading,
    onCopy,
    onShare,
    onDownloadQr,
    onDownloadPoster,
    tableLabelLoading,
    onDownloadTableLabel,
    extraRows,
  } = props;
  const { t } = useTranslation();

  return (
    <Stack spacing={2} data-testid="public-page-link-panel">
      {qr}
      <Typography
        variant="body2"
        sx={{ fontWeight: 700, textAlign: 'center', wordBreak: 'break-all' }}
        data-testid="public-page-link"
      >
        {link.url}
      </Typography>
      {onShare && (
        <DuncitButton
          variant="contained"
          size="large"
          fullWidth
          startIcon={<IosShareRounded />}
          onClick={onShare}
          data-testid="public-page-share-link"
        >
          {t('publicPage.link.share')}
        </DuncitButton>
      )}
      <Stack direction="row" spacing={1}>
        <DuncitButton
          variant={onShare ? 'outlined' : 'contained'}
          startIcon={<ContentCopyRounded />}
          onClick={onCopy}
          data-testid="public-page-copy-link"
          sx={{ flex: 1 }}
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
          sx={{ flex: 1 }}
        >
          {t('publicPage.link.open')}
        </DuncitButton>
      </Stack>
      <Box>
        <Stack divider={<Divider flexItem />}>
          <ActionRow
            icon={<DownloadRounded />}
            label={t('publicPage.link.downloadQr')}
            onClick={onDownloadQr}
            testId="public-page-download-qr"
          />
          <ActionRow
            icon={<PictureAsPdfRounded />}
            label={
              posterLoading
                ? t('publicPage.link.preparingPoster')
                : t('publicPage.link.downloadPoster')
            }
            loading={posterLoading}
            onClick={onDownloadPoster}
            testId="public-page-download-poster"
          />
          {onDownloadTableLabel && (
            <ActionRow
              icon={<TableRestaurantRounded />}
              label={
                tableLabelLoading
                  ? t('publicPage.link.preparingTableLabel')
                  : t('publicPage.link.downloadTableLabel')
              }
              loading={tableLabelLoading}
              onClick={onDownloadTableLabel}
              testId="public-page-download-table-label"
            />
          )}
          {extraRows}
        </Stack>
      </Box>
    </Stack>
  );
}
