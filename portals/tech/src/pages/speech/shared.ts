import { useCallback, useState } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import type { StatusColorMap } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { HealthView } from './queries';

export type Translate = ReturnType<typeof useTranslation>['t'];

export const STATUS_COLORS: StatusColorMap = { COMPLETED: 'success', FAILED: 'error', CANCELLED: 'default', QUEUED: 'info' };

export function statusLabel(status: string, t: Translate): string {
  const labels: Record<string, string> = {
    QUEUED: t('speech.status.queued'),
    PREPROCESSING: t('speech.status.preprocessing'),
    TRANSCRIBING: t('speech.status.transcribing'),
    DIARIZING: t('speech.status.diarizing'),
    ANALYZING: t('speech.status.analyzing'),
    COMPLETED: t('speech.status.completed'),
    FAILED: t('speech.status.failed'),
    CANCELLED: t('speech.status.cancelled'),
  };
  return labels[status] ?? status;
}

export function providerLabel(provider: string | null | undefined, t: Translate): string {
  const labels: Record<string, string> = {
    LOCAL_WHISPER: t('speech.provider.local'),
    SARVAM: t('speech.provider.sarvam'),
    OPENAI: t('speech.provider.openai'),
    AUTO: t('speech.provider.auto'),
  };
  return labels[provider ?? ''] ?? provider ?? '';
}

export function languageLabel(language: string, t: Translate): string {
  const labels: Record<string, string> = { auto: t('speech.studio.languageAuto'), hinglish: t('speech.studio.languageHinglish'), hi: t('speech.studio.languageHi'), en: t('speech.studio.languageEn') };
  return labels[language];
}

/** What the service's health means, and whether it is fine. */
export function healthText(health: HealthView, t: Translate): string {
  switch (health.problem) {
    case 'DISABLED':
      return t('speech.problem.disabled');
    case 'NO_ADDRESS':
      return t('speech.problem.noAddress');
    case 'NO_KEY':
      return t('speech.problem.noKey');
    case 'UNREACHABLE':
      return t('speech.problem.unreachable', { vars: { reason: health.message } });
    case 'NOT_READY':
      return t('speech.problem.notReady', { vars: { reason: health.not_ready_reason } });
    default:
      return t('speech.problem.ok');
  }
}

const two = (value: number) => String(value).padStart(2, '0');

/** 1:02:03, or 2:03 under an hour. */
export function playTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(total % 60)}` : `${minutes}:${two(total % 60)}`;
}

export const isRunning = (status: string): boolean => !['COMPLETED', 'FAILED', 'CANCELLED'].includes(status);

/** Run one action, say how it went, and know which one is under way. */
export function useAction() {
  const { t } = useTranslation();
  const [pending, setPending] = useState('');
  const run = useCallback(
    async (id: string, work: () => Promise<unknown>, done: string): Promise<boolean> => {
      setPending(id);
      let ok = true;
      try {
        await work();
        if (done) notifySuccess(done);
      } catch (error) {
        ok = false;
        notifyError(parseApiError(error, t('speech.actionFailed')));
      }
      setPending('');
      return ok;
    },
    [t]
  );
  return { run, pending };
}

/** Hand the browser a file made here. */
export function saveFile(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
