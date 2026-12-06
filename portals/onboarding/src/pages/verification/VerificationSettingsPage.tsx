import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { QueryGuard } from '@duncit/ui';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';

import {
  UPDATE_VERIFICATION_SETTINGS,
  VERIFICATION_SETTINGS,
  VerificationSettingsForm,
  type VerificationSettings,
  type VerificationSettingsValues,
} from './verification-settings';

interface SettingsResult {
  verificationSettings: VerificationSettings;
}

/**
 * Onboarding › Verification › Settings: which KYC vendor checks PAN and Aadhaar
 * (Sandbox, Cashfree, Surepass — one at a time, or none for manual review) and
 * the daily caps. The vendor keys themselves live in Tech › Environment.
 */
export default function VerificationSettingsPage() {
  const { t } = useTranslation();
  const page = 'onboarding.verificationPage';
  const { data, loading, error } = useQuery<SettingsResult>(VERIFICATION_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [update, { loading: saving }] = useMutation<{ updateVerificationSettings: VerificationSettings }>(UPDATE_VERIFICATION_SETTINGS, {
    refetchQueries: [{ query: VERIFICATION_SETTINGS }],
  });
  const [saveError, setSaveError] = useState<string | null>(null);

  const submit = async (values: VerificationSettingsValues) => {
    setSaveError(null);
    try {
      await update({ variables: { input: values } });
      notifySuccess(t(`${page}.saved`));
    } catch (e) {
      const message = parseApiError(e, t(`${page}.saveFailed`));
      setSaveError(message);
      notifyError(message);
    }
  };

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 880 }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
        <VerifiedUserIcon color="primary" />
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>
            {t(`${page}.settingsTitle`)}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(`${page}.settingsSubtitle`)}
          </Typography>
        </Box>
      </Stack>
      <QueryGuard loading={loading && !data} error={error}>
        {saveError && (
          <Alert severity="error" data-testid="verification-settings-error">
            {saveError}
          </Alert>
        )}
        {data && <VerificationSettingsForm settings={data.verificationSettings} saving={saving} onSubmit={submit} />}
      </QueryGuard>
    </Stack>
  );
}
