import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Link, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { formatDateTime } from '../../utils/dateFormat';
import { GENERATE_POD_BANNERS, type BannerPod } from './queries';

/** One upcoming pod, its Make banners button, and the slides once made — each a link to download. */
export default function PodBannerRow({ pod }: Readonly<{ pod: BannerPod }>) {
  const { t } = useTranslation();
  const [generate, { loading }] = useMutation(GENERATE_POD_BANNERS);
  const [slides, setSlides] = useState<{ url: string }[]>([]);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);

  const make = async () => {
    setOutcome(null);
    try {
      const { data } = await generate({ variables: { pod_id: pod.id } });
      setSlides(data?.generatePodBanners.slides ?? []);
      setOutcome({ ok: true, text: t('shell.podBanners.made') });
    } catch (e) {
      setOutcome({ ok: false, text: parseApiError(e) });
      logs.mWeb.warn('PodBannerRow', 'generatePodBanners', { error: e, pod_id: pod.id });
    }
  };

  return (
    <Stack component="li" spacing={1.25} data-testid={`pod-banners-${pod.id}`}>
      <Stack direction="row" useFlexGap sx={{ gap: 1, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" component="h3">
            {pod.pod_title}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {formatDateTime(pod.pod_date_time)}
          </Typography>
        </Box>
        <DuncitButton size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} loading={loading} onClick={make} data-testid={`pod-banners-make-${pod.id}`}>
          {t(slides.length > 0 ? 'shell.podBanners.remake' : 'shell.podBanners.make')}
        </DuncitButton>
      </Stack>
      {outcome && (
        <Alert severity={outcome.ok ? 'success' : 'error'} data-testid={outcome.ok ? `pod-banners-made-${pod.id}` : `pod-banners-error-${pod.id}`}>
          {outcome.text}
        </Alert>
      )}
      {slides.length > 0 && (
        <>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('shell.podBanners.slideCount', { vars: { count: slides.length } })}
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 1.25 }}>
            {slides.map((slide, index) => (
              <Stack key={slide.url} spacing={0.5}>
                <Box
                  component="img"
                  src={slide.url}
                  alt={t('shell.podBanners.slideAlt', { vars: { n: index + 1, title: pod.pod_title } })}
                  sx={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', borderRadius: 1 }}
                />
                <Link href={slide.url} download target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                  <DownloadIcon fontSize="small" aria-hidden />
                  {t('shell.podBanners.download', { vars: { n: index + 1 } })}
                </Link>
              </Stack>
            ))}
          </Box>
        </>
      )}
    </Stack>
  );
}
