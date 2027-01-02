import { Box, GlobalStyles, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopyOutlined';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import PrintIcon from '@mui/icons-material/PrintOutlined';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useSmartHost } from '../../common/host';
import { neutralButtonSx, onPhone, softButtonSx } from '../../common/phone';
import { useReputationCopy } from '../copy';
import type { ReviewLink } from '../reputation.documents';
import Panel from '../Panel';

/** While this page prints, only the QR shows. */
const PRINT_ONLY_QR = {
  '@media print': {
    'body *': { visibility: 'hidden' },
    '[data-print-area], [data-print-area] *': { visibility: 'visible' },
    '[data-print-area]': { position: 'absolute', insetInlineStart: 0, insetBlockStart: 0 },
  },
} as const;

/** The QR made for a placement: the picture, its link, and Download, Print and Copy link. */
export default function QrResult({ link }: Readonly<{ link: ReviewLink }>) {
  const { t } = useReputationCopy();
  const { logger } = useSmartHost();
  const placement = [t(`venueReputation.links.sources.${link.source}`), link.ref].filter(Boolean).join(' ');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      notifySuccess(t('venueReputation.links.copied'));
    } catch (error) {
      logger.warn('venue-smart', 'reputation.copyLink', { error });
      notifyError(t('venueReputation.common.failed'));
    }
  };
  return (
    <Panel title={placement} testId="reputation-qr">
      <GlobalStyles styles={PRINT_ONLY_QR} />
      <Box data-print-area sx={{ alignSelf: 'center' }}>
        <Box component="img" src={link.qr_data_url} alt={t('venueReputation.links.qrAlt', { vars: { venue: placement } })} sx={{ width: 240, maxWidth: '100%', display: 'block' }} />
      </Box>
      <Typography variant="body2" sx={{ wordBreak: 'break-all' }} data-testid="reputation-qr-url">
        {link.url}
      </Typography>
      {link.source === 'NFC' ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="reputation-qr-nfc">
          {t('venueReputation.links.nfcHint')}
        </Typography>
      ) : null}
      <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, onPhone({ '& > *': { flex: '1 1 auto' } })]}>
        <DuncitButton variant="contained" startIcon={<DownloadIcon />} sx={softButtonSx} component="a" href={link.qr_data_url} download={`${['review-qr', link.source.toLowerCase(), link.ref].filter(Boolean).join('-')}.png`}>
          {t('venueReputation.links.download')}
        </DuncitButton>
        <DuncitButton variant="outlined" startIcon={<PrintIcon />} sx={neutralButtonSx} onClick={() => globalThis.print()}>
          {t('venueReputation.links.print')}
        </DuncitButton>
        <DuncitButton variant="outlined" startIcon={<ContentCopyIcon />} sx={neutralButtonSx} onClick={copy}>
          {t('venueReputation.links.copy')}
        </DuncitButton>
      </Stack>
    </Panel>
  );
}
