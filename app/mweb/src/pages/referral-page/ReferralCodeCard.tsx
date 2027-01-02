import { Card, Stack, Typography } from '@mui/material';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcardOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopyRounded';
import LinkIcon from '@mui/icons-material/LinkRounded';
import { DuncitButton } from '@duncit/buttons';
import IconDisc from '../account-page/IconDisc';
import { useTranslation } from '../../i18n/useTranslation';
import type { MyReferral } from './queries';

interface Props {
  referral: MyReferral;
  onCopyCode: () => void;
  onCopyLink: () => void;
}

const SOFT_ACTION_SX = { flex: 1, bgcolor: 'action.hover' } as const;

/** What referring is worth, then my code and the two ways to copy it. Sharing
 * is the page's pinned action. Native twin: ReferralScreen/ReferralCodeCard. */
export default function ReferralCodeCard({ referral, onCopyCode, onCopyLink }: Readonly<Props>) {
  const { t } = useTranslation();
  const coins =
    referral.coins_per_referral > 0
      ? t('mweb.referral.bothEarn', { vars: { coins: referral.coins_per_referral } })
      : null;

  return (
    <Stack spacing={3}>
      {(coins || referral.gift_description) && (
        <Card data-testid="referral-hero" sx={{ p: 2.5 }}>
          <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center' }}>
            <IconDisc size={56}>
              <CardGiftcardIcon />
            </IconDisc>
            {coins && (
              <Typography component="h2" variant="h6" sx={{ fontWeight: 700 }}>
                {coins}
              </Typography>
            )}
            {referral.gift_description && (
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {referral.gift_description}
              </Typography>
            )}
          </Stack>
        </Card>
      )}

      {/* A code survives being read out loud; a link does the typing for
          whoever receives it. */}
      <Card sx={{ p: 2.5 }}>
        <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
            {t('mweb.referral.yourCode')}
          </Typography>
          <Typography data-testid="referral-code" sx={{ fontSize: 24, fontWeight: 700, letterSpacing: 4, wordBreak: 'break-all' }}>
            {referral.code}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ width: '100%' }}>
            <DuncitButton
              color="inherit"
              size="large"
              startIcon={<ContentCopyIcon />}
              onClick={onCopyCode}
              data-testid="referral-copy-code"
              sx={SOFT_ACTION_SX}
            >
              {t('mweb.referral.copyCode')}
            </DuncitButton>
            <DuncitButton
              color="inherit"
              size="large"
              startIcon={<LinkIcon />}
              onClick={onCopyLink}
              data-testid="referral-copy-link"
              sx={SOFT_ACTION_SX}
            >
              {t('mweb.referral.copyLink')}
            </DuncitButton>
          </Stack>
        </Stack>
      </Card>
    </Stack>
  );
}
