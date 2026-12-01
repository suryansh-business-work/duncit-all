import { useCallback, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  nextTutorialRating,
  withTutorialRating,
  withTutorialSave,
  type TutorialMenuAction,
} from '@duncit/utils';
import { logs } from '@duncit/logs';

import {
  MobileDownloadTutorialDocument,
  MobileMarkTutorialWatchedDocument,
  MobileRateTutorialDocument,
  MobileToggleTutorialSaveDocument,
} from '@/graphql/tutorials';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialNotice, TutorialPatch } from '@/hooks/useTutorialActions';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

/** What each entry of the three-dot menu does. mWeb twin: useLearningMenu. */
export function useTutorialMenu(
  patch: TutorialPatch,
  setNotice: (notice: TutorialNotice | null) => void,
) {
  const { t } = useTranslation();
  const [menuFor, setMenuFor] = useState<TutorialItem | null>(null);
  const [insightsFor, setInsightsFor] = useState<TutorialItem | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);

  const done = useCallback((text: string) => setNotice({ text, failed: false }), [setNotice]);
  const failed = useCallback(
    (action: string, text: string, error: unknown) => {
      logs.mobileApp.warn('useTutorialMenu', action, { error });
      setNotice({ text, failed: true });
    },
    [setNotice],
  );

  const save = useCallback(
    async (item: TutorialItem) => {
      patch(item.id, withTutorialSave(item));
      try {
        const data = await graphqlRequest(
          MobileToggleTutorialSaveDocument,
          { tutorial_id: item.id },
          { auth: true },
        );
        const result = data.toggleTutorialSave;
        patch(item.id, { saved_by_me: result.saved, save_count: result.save_count });
        done(result.saved ? t('mweb.tutorials.savedToast') : t('mweb.tutorials.unsavedToast'));
      } catch (error) {
        patch(item.id, { saved_by_me: item.saved_by_me, save_count: item.save_count });
        failed('toggleSave', t('mweb.tutorials.saveFailed'), error);
      }
    },
    [done, failed, patch, t],
  );

  const rate = useCallback(
    async (item: TutorialItem, helpful: boolean) => {
      const next = nextTutorialRating(item, helpful);
      patch(item.id, withTutorialRating(item, next));
      try {
        const data = await graphqlRequest(
          MobileRateTutorialDocument,
          { tutorial_id: item.id, helpful: next },
          { auth: true },
        );
        const result = data.rateTutorial;
        patch(item.id, {
          helpful_by_me: result.helpful ?? null,
          helpful_count: result.helpful_count,
          not_helpful_count: result.not_helpful_count,
        });
        if (next !== null) done(t('mweb.tutorials.ratedToast'));
      } catch (error) {
        patch(item.id, {
          helpful_by_me: item.helpful_by_me,
          helpful_count: item.helpful_count,
          not_helpful_count: item.not_helpful_count,
        });
        failed('rate', t('mweb.tutorials.rateFailed'), error);
      }
    },
    [done, failed, patch, t],
  );

  const markAsWatched = useCallback(
    async (item: TutorialItem) => {
      patch(item.id, { watched_by_me: true });
      try {
        const data = await graphqlRequest(
          MobileMarkTutorialWatchedDocument,
          { tutorial_id: item.id, manual: true },
          { auth: true },
        );
        patch(item.id, { view_count: data.markTutorialWatched.view_count });
        done(t('mweb.tutorials.watchedToast'));
      } catch (error) {
        patch(item.id, { watched_by_me: item.watched_by_me });
        failed('markWatched', t('mweb.tutorials.watchedFailed'), error);
      }
    },
    [done, failed, patch, t],
  );

  /** Fetch the file, then the system sheet to keep it — the same way the app saves a policy or an invoice. */
  const download = useCallback(
    async (item: TutorialItem) => {
      try {
        const data = await graphqlRequest(
          MobileDownloadTutorialDocument,
          { tutorial_id: item.id },
          { auth: true },
        );
        const { url, file_name } = data.downloadTutorial;
        done(t('mweb.tutorials.downloadStarted'));
        const file = await FileSystem.downloadAsync(
          url,
          `${FileSystem.cacheDirectory}${file_name}`,
        );
        // A code, not copy: the notice says mweb.tutorials.downloadFailed.
        if (file.status >= 400) throw new Error('DOWNLOAD_REFUSED');
        if (!(await Sharing.isAvailableAsync())) throw new Error('SHARING_UNAVAILABLE');
        await Sharing.shareAsync(file.uri, { mimeType: 'video/mp4' });
      } catch (error) {
        failed('download', t('mweb.tutorials.downloadFailed'), error);
      }
    },
    [done, failed, t],
  );

  const run = useCallback(
    async (action: TutorialMenuAction, item: TutorialItem): Promise<void> => {
      setMenuFor(null);
      switch (action) {
        case 'save':
          await save(item);
          break;
        case 'watched':
          await markAsWatched(item);
          break;
        case 'helpful':
          await rate(item, true);
          break;
        case 'notHelpful':
          await rate(item, false);
          break;
        case 'download':
          await download(item);
          break;
        case 'insights':
          setInsightsFor(item);
          break;
        default:
          setReportFor(item.id);
      }
    },
    [download, markAsWatched, rate, save],
  );

  return {
    menuFor,
    openMenu: setMenuFor,
    closeMenu: () => setMenuFor(null),
    run,
    insightsFor,
    closeInsights: () => setInsightsFor(null),
    reportFor,
    closeReport: () => setReportFor(null),
  };
}
