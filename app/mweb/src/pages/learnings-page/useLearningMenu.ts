import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { nextTutorialRating, withTutorialRating, withTutorialSave, type TutorialMenuAction } from '@duncit/utils';
import { notifyError, notifySuccess } from '../../components/notify';
import { useTranslation } from '../../i18n/useTranslation';
import {
  DOWNLOAD_LEARNING,
  MARK_LEARNING_WATCHED,
  RATE_LEARNING,
  TOGGLE_LEARNING_SAVE,
  type DownloadLearningData,
  type LearningCard,
  type MarkWatchedData,
  type RateLearningData,
  type ToggleSaveData,
} from './queries';
import type { LearningPatch } from './useLearningActions';

/** Ask the browser to save a link. The server answers it as an attachment. */
function saveLink(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.target = '_blank';
  document.body.append(link);
  link.click();
  link.remove();
}

/** What each entry of the three-dot menu does. Native twin: useTutorialMenu. */
export function useLearningMenu(patch: LearningPatch) {
  const { t } = useTranslation();
  const [insightsFor, setInsightsFor] = useState<LearningCard | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [toggleSave] = useMutation<ToggleSaveData>(TOGGLE_LEARNING_SAVE);
  const [rateLearning] = useMutation<RateLearningData>(RATE_LEARNING);
  const [markWatched] = useMutation<MarkWatchedData>(MARK_LEARNING_WATCHED);
  const [requestDownload] = useMutation<DownloadLearningData>(DOWNLOAD_LEARNING);

  const failed = useCallback(
    (action: string, message: string, error: unknown) => {
      logs.mWeb.warn('LearningsPage', action, { error });
      notifyError(message);
    },
    [],
  );

  const save = useCallback(
    async (card: LearningCard) => {
      patch(card.id, withTutorialSave(card));
      try {
        const { data } = await toggleSave({ variables: { tutorial_id: card.id } });
        const result = data?.toggleTutorialSave;
        if (!result) return;
        patch(card.id, { saved_by_me: result.saved, save_count: result.save_count });
        notifySuccess(result.saved ? t('mweb.tutorials.savedToast') : t('mweb.tutorials.unsavedToast'));
      } catch (error) {
        patch(card.id, { saved_by_me: card.saved_by_me, save_count: card.save_count });
        failed('toggleSave', t('mweb.tutorials.saveFailed'), error);
      }
    },
    [failed, patch, t, toggleSave],
  );

  const rate = useCallback(
    async (card: LearningCard, helpful: boolean) => {
      const next = nextTutorialRating(card, helpful);
      patch(card.id, withTutorialRating(card, next));
      try {
        const { data } = await rateLearning({ variables: { tutorial_id: card.id, helpful: next } });
        const result = data?.rateTutorial;
        if (!result) return;
        patch(card.id, {
          helpful_by_me: result.helpful ?? null,
          helpful_count: result.helpful_count,
          not_helpful_count: result.not_helpful_count,
        });
        if (next !== null) notifySuccess(t('mweb.tutorials.ratedToast'));
      } catch (error) {
        patch(card.id, {
          helpful_by_me: card.helpful_by_me,
          helpful_count: card.helpful_count,
          not_helpful_count: card.not_helpful_count,
        });
        failed('rate', t('mweb.tutorials.rateFailed'), error);
      }
    },
    [failed, patch, rateLearning, t],
  );

  const markAsWatched = useCallback(
    async (card: LearningCard) => {
      patch(card.id, { watched_by_me: true });
      try {
        const { data } = await markWatched({ variables: { tutorial_id: card.id, manual: true } });
        if (data) patch(card.id, { view_count: data.markTutorialWatched.view_count });
        notifySuccess(t('mweb.tutorials.watchedToast'));
      } catch (error) {
        patch(card.id, { watched_by_me: card.watched_by_me });
        failed('markWatched', t('mweb.tutorials.watchedFailed'), error);
      }
    },
    [failed, markWatched, patch, t],
  );

  const download = useCallback(
    async (card: LearningCard) => {
      try {
        const { data } = await requestDownload({ variables: { tutorial_id: card.id } });
        if (!data) throw new Error(t('mweb.tutorials.downloadFailed'));
        saveLink(data.downloadTutorial.url, data.downloadTutorial.file_name);
        notifySuccess(t('mweb.tutorials.downloadStarted'));
      } catch (error) {
        failed('download', t('mweb.tutorials.downloadFailed'), error);
      }
    },
    [failed, requestDownload, t],
  );

  const run = useCallback(
    async (action: TutorialMenuAction, card: LearningCard): Promise<void> => {
      switch (action) {
        case 'save':
          await save(card);
          break;
        case 'watched':
          await markAsWatched(card);
          break;
        case 'helpful':
          await rate(card, true);
          break;
        case 'notHelpful':
          await rate(card, false);
          break;
        case 'download':
          await download(card);
          break;
        case 'insights':
          setInsightsFor(card);
          break;
        default:
          setReportFor(card.id);
      }
    },
    [download, markAsWatched, rate, save],
  );

  return { run, insightsFor, reportFor, closeInsights: () => setInsightsFor(null), closeReport: () => setReportFor(null) };
}
