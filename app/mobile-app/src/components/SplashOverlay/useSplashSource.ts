import { useBranding } from '@/hooks/useBranding';
import type { SplashSource } from './types';

const LAUNCH_LOGO = require('../../../assets/duncit-logo.png');
/** app.json's expo-splash-screen `imageWidth`. */
const LAUNCH_LOGO_SIZE = 220;

/** The member app's boot splash: Admin > Branding > Mobile app. */
export function useSplashSource(): SplashSource {
  const { data, error } = useBranding();
  const branding = data?.branding;
  return {
    answered: Boolean(data),
    failed: Boolean(error),
    phone: { url: branding?.mobile_splash_url, type: branding?.mobile_splash_type },
    fold: { url: branding?.mobile_splash_fold_url, type: branding?.mobile_splash_fold_type },
    launch: LAUNCH_LOGO,
    launchSize: LAUNCH_LOGO_SIZE,
    brandLogo: true,
  };
}
