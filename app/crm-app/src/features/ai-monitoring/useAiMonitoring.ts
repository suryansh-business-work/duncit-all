import { useEffect } from 'react';
import { create } from 'zustand';
import {
  isAiMonitoringChipVisible,
  resolveAiMonitoringCopy,
  type AiMonitoringConfig,
  type AiMonitoringCopy,
} from '@duncit/ai-monitoring';
import { fireAndForget, logs } from '@duncit/logs';

import { CrmAppAiMonitoringDocument } from '@/graphql/aiMonitoring';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

interface AiMonitoringState {
  config: AiMonitoringConfig | null;
  /** One read per app session: the notice is the same for everybody. */
  asked: boolean;
  load: () => Promise<void>;
}

export const useAiMonitoringStore = create<AiMonitoringState>((set, get) => ({
  config: null,
  asked: false,
  load: async () => {
    if (get().asked) return;
    set({ asked: true });
    try {
      const { aiMonitoringConfig: saved } = await gqlRequest(CrmAppAiMonitoringDocument, {});
      set({
        config: {
          ...saved,
          chip_label: saved.chip_label ?? null,
          dialog_title: saved.dialog_title ?? null,
          dialog_intro: saved.dialog_intro ?? null,
          dialog_footnote: saved.dialog_footnote ?? null,
          dismiss_label: saved.dismiss_label ?? null,
        },
      });
    } catch (error) {
      // The bundled notice is complete on its own; the next upload field asks again.
      set({ asked: false });
      logs.crmApp.warn('crm-app/AiMonitoring', 'load', { error });
    }
  },
}));

/**
 * The AI Monitoring notice beside an upload field, as the portal resolves it:
 * the admin's own sentences over the bundled ones, and hidden only when the
 * admin switched it off.
 */
export function useAiMonitoring(): { visible: boolean; copy: AiMonitoringCopy } {
  const { t } = useTranslation();
  const config = useAiMonitoringStore((s) => s.config);
  useEffect(() => {
    fireAndForget(
      useAiMonitoringStore.getState().load(),
      logs.crmApp,
      'crm-app/AiMonitoring',
      'load',
    );
  }, []);
  return { visible: isAiMonitoringChipVisible(config), copy: resolveAiMonitoringCopy(config, t) };
}
