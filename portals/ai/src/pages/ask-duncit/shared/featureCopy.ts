import type { useTranslation } from '@duncit/shell';
import type { FeatureKey } from './types';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Each feature's name and what it does. Every key written out once, so the translation gate can see it. */
export const featureCopy = (t: Translate): Record<FeatureKey, { label: string; hint: string }> => ({
  voice: { label: t('ai.askDuncit.features.voice'), hint: t('ai.askDuncit.features.voiceHint') },
  uploads: { label: t('ai.askDuncit.features.uploads'), hint: t('ai.askDuncit.features.uploadsHint') },
  memory: { label: t('ai.askDuncit.features.memory'), hint: t('ai.askDuncit.features.memoryHint') },
  proactive_alerts: { label: t('ai.askDuncit.features.alerts'), hint: t('ai.askDuncit.features.alertsHint') },
  knowledge_base: { label: t('ai.askDuncit.features.knowledge'), hint: t('ai.askDuncit.features.knowledgeHint') },
  write_actions: { label: t('ai.askDuncit.features.writes'), hint: t('ai.askDuncit.features.writesHint') },
  evaluation: { label: t('ai.askDuncit.features.evaluation'), hint: t('ai.askDuncit.features.evaluationHint') },
  rollback: { label: t('ai.askDuncit.features.rollback'), hint: t('ai.askDuncit.features.rollbackHint') },
  handover: { label: t('ai.askDuncit.features.handover'), hint: t('ai.askDuncit.features.handoverHint') },
  chat_history: { label: t('ai.askDuncit.features.history'), hint: t('ai.askDuncit.features.historyHint') },
});
