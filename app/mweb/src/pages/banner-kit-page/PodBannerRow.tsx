import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Link, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DownloadIcon from '@mui/icons-material/Download';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { formatDateTime } from '../../utils/dateFormat';
import { GENERATE_POD_BANNERS, type BannerPod } from './queries';

/** One upcoming pod, its Make banners button, and the slides once made — each a link to download. */
export default function PodBannerRow({ pod }: Readonly<{ pod: BannerPod }>) {
  const { t } = useTranslation();
  const [generate, { loading }] = useMutation(GENERATE_POD_BANNERS);
  const [slides, setSlides] = useState<{ url: string }[]>([]);
  const [made, setMade] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = async () => {
    setMade(false);
    setError(null);
    try {
      const { data } = await generate({ variables: { pod_id: pod.id } });
      setSlides(data?.generatePodBanners.slides ?? []);
      setMade(true);
    } catch (e) {
      setError(parseApiError(e));
      logs.mWeb.warn('PodBannerRow', 'generatePodBanners', { error: e, pod_id: pod.id });
    }
  };

  const hasSlides = slides.length > 0;

  return (
    <Stack
      component="li"
      spacing={1.5}
      sx={{ ...SURFACE_SX, p: 2 }}
      data-testid={`pod-banners-${pod.id}`}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
          {pod.pod_title}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {formatDateTime(pod.pod_date_time)}
        </Typography>
        {made && (
          <Typography
            variant="body2"
            role="status"
            sx={{ color: 'success.main' }}
            data-testid={`pod-banners-made-${pod.id}`}
          >
            {[
              t('shell.podBanners.made'),
              t('shell.podBanners.slideCount', { vars: { count: slides.length } }),
            ].join(' · ')}
          </Typography>
        )}
      </Box>
      {error && (
        <Alert severity="error" data-testid={`pod-banners-error-${pod.id}`}>
          {error}
        </Alert>
      )}
      {hasSlides && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25 }}>
          {slides.map((slide, index) => (
            <Stack key={slide.url} spacing={0.5} sx={{ alignItems: 'center' }}>
              <Box
                component="img"
                src={slide.url}
                alt={t('shell.podBanners.slideAlt', {
                  vars: { n: index + 1, title: pod.pod_title },
                })}
                sx={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', borderRadius: `${radii.xs}px` }}
              />
              <Link
                href={slide.url}
                download
                target="_blank"
                rel="noopener noreferrer"
                variant="body2"
                aria-label={t('shell.podBanners.download', { vars: { n: index + 1 } })}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                  minHeight: 44,
                  fontWeight: 600,
                }}
              >
                <DownloadIcon fontSize="small" aria-hidden />
                {t('shell.podBanners.slide', { vars: { n: index + 1 } })}
              </Link>
            </Stack>
          ))}
        </Box>
      )}
      <DuncitButton
        variant={hasSlides ? 'outlined' : 'contained'}
        size="large"
        fullWidth
        startIcon={<AutoAwesomeIcon />}
        loading={loading}
        onClick={make}
        data-testid={`pod-banners-make-${pod.id}`}
      >
        {t(hasSlides ? 'shell.podBanners.remake' : 'shell.podBanners.make')}
      </DuncitButton>
    </Stack>
  );
}
