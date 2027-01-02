import { Alert, CircularProgress, Stack, Typography } from '@mui/material';
import { findCommChannel } from '@duncit/utils';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { AuthMessagesCard, useCommPreference } from '../account-page/comm-preference';
import AddContactPrompt from '../../components/AddContactPrompt';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * SMS Preference — Mail Preference's and WhatsApp Preference's twin, for the
 * one channel that has a single use.
 *
 * There is deliberately no category list here: an authentication message is
 * the only text Duncit sends today, so a list would be one row long and the
 * rest of the screen would be switches that control nothing. The screen says
 * that out loud instead — a preferences page with one switch reads as broken
 * unless it explains why there is one.
 */
export default function SmsPreferencePage() {
  const { t } = useTranslation();
  const state = useCommPreference();
  const sms = findCommChannel(state.preference?.channels, 'SMS');

  if (state.loading) {
    return (
      <Stack
        data-testid="sms-preference-loading"
        sx={{
          alignItems: "center",
          p: 6
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }

  if (state.loadFailed || !sms) {
    return (
      <Stack spacing={2} sx={{ maxWidth: 640, mx: 'auto', pb: 4 }}>
        <Alert data-testid="sms-preference-error" severity="error">{t('mweb.smsPreference.loadFailed')}</Alert>
      </Stack>
    );
  }

  // Hoisted out of the JSX so the branch sits at nesting zero and the layout
  // below stays a layout (S3776).
  const subtitle = sms.reachable
    ? t('mweb.smsPreference.subtitle', { vars: { destination: sms.destination } })
    : t('mweb.smsPreference.noNumber');

  return (
    <Stack data-testid="sms-preference-page" spacing={2} sx={{ maxWidth: 640, mx: 'auto', pb: 4, ...RISE_CHILDREN_SX }}>
      <Stack spacing={0.5}>
        <Typography component="h1" sx={{ fontSize: 20, fontWeight: 600 }}>
          {t('mweb.smsPreference.title')}
        </Typography>
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          {subtitle}
        </Typography>
      </Stack>

      {!sms.reachable && (
        <AddContactPrompt
          channel="PHONE"
          testId="sms-preference-add-number"
          label={t('mweb.contactChange.addPhone')}
          onAdded={() => {
            state.refetch().catch((error: unknown) => logs.mWeb.warn('SmsPreferencePage', 'refetch', { error }));
          }}
        />
      )}

      <AuthMessagesCard channel="SMS" />

      <Typography variant="body2" sx={{ color: 'text.secondary', px: 1 }}>
        {t('mweb.smsPreference.authOnly')}
      </Typography>
    </Stack>
  );
}
