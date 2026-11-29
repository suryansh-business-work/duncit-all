import { Link, Stack } from '@mui/material';
import { InfoRow, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { BANNER_THEME_LABEL } from '../../pod-promos-page/copy';
import TrackingLink from '../../pod-promos-page/promos/TrackingLink';
import AssetById from '../assets/AssetById';
import { ENGINE_COLOR, ENGINE_LABEL, SIZE_LABEL } from '../copy';
import type { PodBanner } from '../queries';

/** What the banner is: the pod, its size, how it was designed, the images and words it uses, its link and who made it. */
export default function BannerFacts({ banner }: Readonly<{ banner: PodBanner }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const when = (value: string | null) => (value ? formatDateTime(new Date(value)) : '');
  const template = banner.template;

  return (
    <Stack spacing={1.5} data-testid="banner-facts">
      <InfoRow
        label={t('marketing.banners.colPod')}
        value={
          <Link href={banner.pod_url} target="_blank" rel="noopener noreferrer">
            {banner.pod_title}
          </Link>
        }
      />
      <InfoRow label={t('marketing.banners.colSize')} value={t(SIZE_LABEL[banner.size])} />
      <InfoRow
        label={t('marketing.banners.colEngine')}
        value={<StatusChip size="small" status={banner.engine} colorMap={ENGINE_COLOR} label={t(ENGINE_LABEL[banner.engine])} />}
      />
      {template && (
        <InfoRow label={t('marketing.podPromo.bannerTheme')} value={template.style ? t(BANNER_THEME_LABEL[template.style]) : t('marketing.podPromo.themeAuto')} />
      )}
      {template?.headline && <InfoRow label={t('marketing.banners.headline')} value={template.headline} />}
      {template?.cta_text && <InfoRow label={t('marketing.banners.cta')} value={template.cta_text} />}
      <InfoRow
        label={t('marketing.banners.resourcesUsed')}
        value={
          banner.asset_ids.length > 0 ? (
            <Stack spacing={1} sx={{ mt: 0.5 }}>
              {banner.asset_ids.map((id) => (
                <AssetById key={id} id={id} />
              ))}
            </Stack>
          ) : (
            t('marketing.banners.noResources')
          )
        }
      />
      {banner.tracking_url && <TrackingLink url={banner.tracking_url} />}
      <InfoRow label={t('marketing.banners.colMade')} value={t('marketing.banners.byOn', { vars: { name: banner.created_by_name || t('marketing.mediaLibrary.someone'), when: when(banner.created_at) } })} />
      {banner.updated_at && banner.updated_at !== banner.created_at && (
        <InfoRow label={t('marketing.banners.redrawnLabel')} value={t('marketing.banners.byOn', { vars: { name: banner.updated_by_name || t('marketing.mediaLibrary.someone'), when: when(banner.updated_at) } })} />
      )}
    </Stack>
  );
}
