import type { ReactNode } from 'react';
import { Divider, Stack } from '@mui/material';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import TableRestaurantRounded from '@mui/icons-material/TableRestaurantRounded';
import { useTranslation } from '@duncit/app-settings';
import { ActionRow } from './ActionRow';

interface Props {
  posterLoading: boolean;
  onDownloadQr: () => void;
  onDownloadPoster: () => void;
  /** Venues only: the table label. Absent for a host page, which has no tables. */
  tableLabelLoading?: boolean;
  onDownloadTableLabel?: () => void;
  /** More rows under the downloads (the page's numbers). */
  children?: ReactNode;
}

/** A published page's downloads on a phone, one full-width row each. */
export function PublishedLinkRows({
  posterLoading,
  onDownloadQr,
  onDownloadPoster,
  tableLabelLoading,
  onDownloadTableLabel,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <Stack divider={<Divider flexItem />} data-testid="public-page-rows">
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
      {children}
    </Stack>
  );
}
