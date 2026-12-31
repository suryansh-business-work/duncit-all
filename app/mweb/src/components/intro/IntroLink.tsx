import { useLocation, useNavigate } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { auth, radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';

const { scrim } = auth.hero;

/**
 * The login screen's way back to the slider, which otherwise shows only once.
 * It sits over the clear top of the hero photo, so it carries the scrim behind
 * its words. Native twin: screens/LoginScreen/IntroLink.
 */
export default function IntroLink() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (
    <DuncitButton
      data-testid="login-intro"
      variant="text"
      size="small"
      onClick={() => navigate({ pathname, search }, { state: { intro: true } })}
      sx={{
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        right: 0,
        zIndex: 2,
        minHeight: 44,
        px: 2,
        borderRadius: `${radii.pill}px`,
        color: 'common.white',
        '&, &:hover': { bgcolor: scrim.ground },
      }}
    >
      {t('mweb.intro.gettingStarted')}
    </DuncitButton>
  );
}
