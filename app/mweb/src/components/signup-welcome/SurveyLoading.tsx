import { CircularProgress, Stack } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import SettingUp from '../SettingUp';

/** The survey's loader: a brand-new account is told what is being set up. */
export default function SurveyLoading({ justJoined }: Readonly<{ justJoined: boolean }>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="survey-loading" sx={{ alignItems: 'center', p: 6 }}>
      {justJoined ? <SettingUp /> : <CircularProgress aria-label={t('mweb.a11y.loading')} />}
    </Stack>
  );
}
