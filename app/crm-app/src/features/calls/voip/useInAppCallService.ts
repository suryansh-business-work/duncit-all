import { useEffect } from 'react';
import { CrmTelephony } from 'crm-telephony';

import { useTranslation } from '@/hooks/useTranslation';
import { isLiveCall } from '../callLine';
import { useCallStore } from '../callStore';
import { useVoipStore } from './voipStore';

/**
 * What a call talked from the app needs from the phone around it: Android
 * keeps the microphone on while the app is in the background (a foreground
 * service with its ongoing notification) and sends the sound to the speaker
 * when asked; a call the app could not dial is closed on the server.
 */
export function useInAppCallService(): void {
  const { t } = useTranslation();
  // The live call talked from the app, if there is one.
  const lead = useCallStore((s) => (s.inApp && isLiveCall(s) ? s.lead : null));
  const speaker = useVoipStore((s) => s.speaker);

  useEffect(
    () =>
      useVoipStore.subscribe((now, before) => {
        if (now.error && now.error !== before.error)
          useCallStore.getState().cancelUnplaced(t('crm.call.callFailed'));
      }),
    [t],
  );

  useEffect(() => {
    if (!lead || !CrmTelephony) return undefined;
    const phone = CrmTelephony;
    phone.startVoipCall({
      channelName: t('crmApp.call.voipChannel'),
      title: t('crmApp.call.voipOngoing', { vars: { name: lead.leadName } }),
      body: t('crmApp.call.voipOngoingBody'),
    });
    return () => {
      phone.stopVoipCall();
      useVoipStore.setState({ speaker: false });
    };
  }, [lead, t]);

  useEffect(() => {
    if (lead) CrmTelephony?.setSpeaker(speaker);
  }, [lead, speaker]);
}
