import { Box, Typography } from '@mui/material';
import FeatureCard from '../../components/ui-standard/FeatureCard';
import PillCta from '../../components/ui-standard/PillCta';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  isHost: boolean;
  onCreatePod: () => void;
  onBecomeHost: () => void;
  /** Admin › Branding › Host card picture; the card is text-only without it. */
  imageUrl?: string;
}

/** The card's height in the design standard. */
const MIN_HEIGHT = 140;

/**
 * "Host your own pod" as the design standard's feature card: the title with
 * "pod" in the accent, one line on what hosting is, the Create Pod pill, and
 * the admin's picture on the right. Hosts go straight to pod creation;
 * everyone else is invited into the become-a-host flow. Native twin:
 * HostCtaBanner.
 */
export default function HostCtaBanner({ isHost, onCreatePod, onBecomeHost, imageUrl }: Readonly<Props>) {
  const { t } = useTranslation();
  const media = imageUrl ? (
    <Box
      component="img"
      src={imageUrl}
      alt=""
      data-testid="host-cta-banner-image"
      sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
    />
  ) : undefined;

  return (
    <FeatureCard testId="host-cta-banner" tinted media={media} minHeight={MIN_HEIGHT}>
      <Typography component="h2" sx={{ fontSize: '1.4375rem', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
        {isHost ? (
          <>
            {t('mweb.home.hostCtaLead')}{' '}
            <Box component="em" sx={{ color: 'accent.main', fontStyle: 'italic' }}>
              {t('mweb.home.hostCtaAccent')}
            </Box>
          </>
        ) : (
          t('mweb.home.becomeHostCtaTitle')
        )}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.35 }}>
        {isHost ? t('mweb.home.hostCtaSubtitle') : t('mweb.home.becomeHostCtaSubtitle')}
      </Typography>
      <Box sx={{ mt: 1 }}>
        <PillCta
          testId="host-cta-banner-button"
          label={isHost ? t('mweb.home.hostCtaButton') : t('mweb.home.becomeHostCtaButton')}
          onClick={isHost ? onCreatePod : onBecomeHost}
        />
      </Box>
    </FeatureCard>
  );
}
