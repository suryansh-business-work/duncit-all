import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { APP_PAGES, APP_TUTORIALS_TABLE, type AppPagesData, type AppTutorialRow, type CaptionOwner } from '../queries';

/** Learning videos read for the picker: an app lists a handful, never pages of them. */
const VIDEOS_PAGE_SIZE = 100;

export interface CaptionVideoOption {
  /** `promo`, or the Learning's id — what the `video` URL parameter holds. */
  value: string;
  label: string;
  owner: CaptionOwner;
}

/** The videos of one app that can have subtitles: its promo video (once saved), then its Learning videos. */
export function useCaptionVideos(appId: string) {
  const { t } = useTranslation();
  const pages = useQuery<AppPagesData>(APP_PAGES, { fetchPolicy: 'cache-and-network' });
  const videos = useQuery<{ tutorialsTable: { rows: AppTutorialRow[] } }>(APP_TUTORIALS_TABLE, {
    variables: { query: { page: 1, page_size: VIDEOS_PAGE_SIZE, sort_by: 'sort_order', sort_dir: 'asc', filters: [{ field: 'apps', op: 'eq', value: appId }] } },
    fetchPolicy: 'cache-and-network',
  });
  const promoUrl = pages.data?.appPages.find((page) => page.app_id === appId)?.promo_video_url ?? '';
  const rows = videos.data?.tutorialsTable.rows;

  const options = useMemo<CaptionVideoOption[]>(() => {
    const promo: CaptionVideoOption[] = promoUrl
      ? [{ value: 'promo', label: t('websiteApp.apps.captions.promoVideo'), owner: { kind: 'APP_PROMO', id: appId, video_url: promoUrl } }]
      : [];
    const learnings = (rows ?? []).map((row) => ({ value: row.id, label: row.title, owner: { kind: 'TUTORIAL' as const, id: row.id, video_url: row.video_url } }));
    return [...promo, ...learnings];
  }, [appId, promoUrl, rows, t]);

  const loading = (pages.loading && !pages.data) || (videos.loading && !videos.data);
  return { options, loading, error: pages.error ?? videos.error };
}
