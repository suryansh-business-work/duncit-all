import { useLocation } from 'react-router';
import { useTranslation } from '@duncit/shell';
import ConsoleMoved from '../../components/ConsoleMoved';
import { urlConfigs } from '../../config/url-configs';

/**
 * The old addresses of MSG91 OTP Logs (Logs, Analytics, MSG91 Settings): the
 * whole menu is the Communications console's, at the same paths.
 * Route: /msg91-otp/*
 */
export default function Msg91MovedPage() {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  return (
    <ConsoleMoved
      title={t('tech.msg91.movedTitle')}
      body={t('tech.msg91.movedBody')}
      open={t('tech.msg91.movedOpen')}
      href={`${urlConfigs.communicationsUrl}${pathname}${search}`}
      testId="msg91-moved"
    />
  );
}
