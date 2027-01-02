import type { ImageSourcePropType } from 'react-native';
import type { SplashAsset } from '@duncit/utils';

/**
 * Where an app's boot splash gets its pictures. The member app answers with
 * Admin > Branding's mobile splash; each studio app answers with its own
 * (its `useSplashSource` override).
 */
export interface SplashSource {
  /** The server has said what to show. */
  answered: boolean;
  /** It could not be asked. */
  failed: boolean;
  /** The splash for an ordinary phone, and the one for a wide screen. */
  phone: SplashAsset;
  fold: SplashAsset;
  /** The mark of the OS splash (the first frame repeats it) and its width there. */
  launch: ImageSourcePropType;
  launchSize: number;
  /** With no art set, the admin's logo takes the launch mark's place. */
  brandLogo: boolean;
}
