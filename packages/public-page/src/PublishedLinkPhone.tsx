import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { softGround } from './soft-ground';
import type { PublishedLinkProps } from './PublishedLinkPanel';

const SOFT_BUTTON_SX = { flex: 1, bgcolor: softGround } as const;

/**
 * The published link on a phone: the QR first, then Share (where the browser
 * can) and Copy and Open. The downloads sit in their own card under this one
 * (PublishedLinkRows).
 */
export function PublishedLinkPhone(props: Readonly<PublishedLinkProps & { qr: ReactNode }>) {
  const { link, qr, onCopy, onShare } = props;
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
          variant={onShare ? 'text' : 'contained'}
          color={onShare ? 'inherit' : 'primary'}
          startIcon={<ContentCopyRounded />}
          onClick={onCopy}
          data-testid="public-page-copy-link"
          sx={onShare ? SOFT_BUTTON_SX : { flex: 1 }}
        >
          {t('publicPage.link.copy')}
        </DuncitButton>
        <DuncitButton
          color="inherit"
          startIcon={<OpenInNewRounded />}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="public-page-open-link"
          sx={SOFT_BUTTON_SX}
        >
          {t('publicPage.link.open')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
