import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { Alert, Box, CircularProgress, Snackbar, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import ConfirmDialog from '../../components/ConfirmDialog';
import { OptOutReasonCard } from '../../components/opt-out-reason';
import { AuthMessagesCard } from '../account-page/comm-preference';
import MailPreferenceSection from './MailPreferenceSection';
import MailPreferenceNoEmail from './MailPreferenceNoEmail';
import { useUserInfo } from '../../user-info/useUserInfo';
import { useMailPreferences, type MailPreferenceToken } from './useMailPreferences';
import { RISE_IN_SX } from '../../components/motion/riseChildren';

interface Props {
  /**
   * True for `/unsubscribe`, the page an email link opens. It reads the
   * signature out of the query string instead of the session — nobody clicking
   * "unsubscribe" in their inbox is signed in, and asking them to be is how an
   * opt-out turns into a complaint.
   */
  fromLink?: boolean;
}

/** The signature in the URL, or null when there isn't a usable one. */
function tokenFrom(params: URLSearchParams): MailPreferenceToken | null {
  const e = params.get('e');
  const t = params.get('t');
  return e && t ? { e, t } : null;
}

/**
 * Mail Preference — every kind of email Duncit sends, and which ones this
 * person still wants. Reached from Profile when signed in, and straight from
 * the footer of any opt-out-able email when not.
 */
export default function MailPreferencePage({ fromLink = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = fromLink ? tokenFrom(params) : null;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const ref = params.get('r');
  const state = useMailPreferences(token, ref);
  const { me } = useUserInfo();

  // A link with no signature at all, or one the server would not accept.
  if (fromLink && (token === null || state.linkInvalid)) {
    return (
      <Stack
        spacing={2}
        data-testid="mail-preference-page-invalid-link"
        sx={{ maxWidth: 640, mx: 'auto', p: 2 }}
      >
        <Alert severity="warning" data-testid="mail-preference-page-invalid-link-alert">
          {t('mailPreference.linkInvalid')}
        </Alert>
        <DuncitButton
          data-testid="mail-preference-page-sign-in-button"
          component={RouterLink}
          to={`/account/mail-preference${ref ? `?r=${encodeURIComponent(ref)}` : ''}`}
          variant="contained"
        >
          {t('mailPreference.signIn')}
        </DuncitButton>
      </Stack>
    );
  }

  if (state.loading) {
    return (
      <Stack
        data-testid="mail-preference-page-loading"
        sx={{
          alignItems: "center",
          p: 6
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }

  // There are no email preferences without an address, so the way on is to add one.
  if (!fromLink && me && !me.email) return <MailPreferenceNoEmail onAdded={state.reload} />;

  if (!state.preference) {
    return (
      <Alert severity="error" data-testid="mail-preference-page-load-error">
        {t('mailPreference.loadFailed')}
      </Alert>
    );
  }

  const optional = state.preference.categories.filter((item) => !item.required);
  const required = state.preference.categories.filter((item) => item.required);
  const allOff = optional.every((item) => !item.enabled);
  // Computed here rather than inline in the prop so the branch sits at nesting
  // zero and the JSX below stays a layout (S3776).
  const bulkLabel = allOff
    ? t('mailPreference.resubscribeAll')
    : t('mailPreference.unsubscribeAll');
  const bulkAction = () => {
    if (allOff) {
      state.setAll(true);
      return;
    }
    setConfirmOpen(true);
  };

  // An opt-out is confirmed by email, so the snackbar says so. Hoisted out of
  // the JSX to keep the branch at nesting zero (S3776).
  const savedMessage = state.confirmationSent
    ? `${t('mailPreference.saved')} ${t('mailPreference.confirmationSent')}`
    : t('mailPreference.saved');

  const bulkButton =
    allOff && !state.canResubscribeAll ? null : (
      <Box sx={{ pt: 1.5 }}>
        <DuncitButton
          fullWidth
          size="large"
          data-testid="mail-preference-page-bulk-button"
          color={allOff ? 'primary' : 'error'}
          onClick={bulkAction}
          disabled={state.busyCategory !== null}
          sx={{ bgcolor: (theme) => alpha(theme.palette[allOff ? 'primary' : 'error'].main, 0.1) }}
        >
          {bulkLabel}
        </DuncitButton>
      </Box>
    );

  return (
    <Stack spacing={2} data-testid="mail-preference-page" sx={{ maxWidth: 640, mx: 'auto', pb: 4, ...RISE_IN_SX }}>
      <Stack spacing={0.5}>
        <Typography component="h1" data-testid="mail-preference-page-title" sx={{ fontSize: 20, fontWeight: 600 }}>
          {fromLink ? t('mailPreference.linkTitle') : t('mailPreference.title')}
        </Typography>
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          {t('mailPreference.subtitle', { vars: { email: state.preference.email } })}
        </Typography>
      </Stack>

      {state.saveFailed && (
        <Alert severity="error" data-testid="mail-preference-page-save-failed">
          {t('mailPreference.saveFailed')}
        </Alert>
      )}

      <OptOutReasonCard state={state.reason} />

      {/* Signed-in only: `/unsubscribe` is read by somebody in their inbox
          who has no session, and the sheet this card writes needs one. */}
      {!fromLink && <AuthMessagesCard channel="EMAIL" />}

      <MailPreferenceSection
        heading={t('mailPreference.optionalHeading')}
        items={optional}
        busyCategory={state.busyCategory}
        onChange={state.setCategory}
        footer={bulkButton}
        testId="mail-preference-optional-section"
      />

      <MailPreferenceSection
        heading={t('mailPreference.requiredHeading')}
        hint={t('mailPreference.requiredHint')}
        items={required}
        busyCategory={state.busyCategory}
        onChange={state.setCategory}
        testId="mail-preference-required-section"
      />

      <ConfirmDialog
        testId="mail-preference-confirm"
        open={confirmOpen}
        title={t('mailPreference.unsubscribeAllTitle')}
        message={t('mailPreference.unsubscribeAllMessage')}
        confirmLabel={t('mailPreference.unsubscribeAll')}
        destructive
        busy={state.busyCategory !== null}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          state.setAll(false);
        }}
      />

      <Snackbar
        open={state.saved}
        autoHideDuration={2500}
        onClose={state.dismissSaved}
        message={savedMessage}
        data-testid="mail-preference-page-snackbar"
      />
    </Stack>
  );
}
