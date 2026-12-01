import { navigationRef } from '@/navigation/navigationRef';
import { useAiLimitStore } from '@/stores/ai-limit.store';
import { useAuthStore } from '@/stores/auth.store';
import { AiLimitDialog } from './AiLimitDialog';

/**
 * The "AI usage limit reached" dialog at the app root, over every screen. Opens
 * when anything raises it (ai-limit.store). Signed-in members only: there is
 * nobody to raise the limit of otherwise. Twin of mWeb's AiLimitHost.
 */
export function AiLimitGate() {
  const notice = useAiLimitStore((s) => s.notice);
  const close = useAiLimitStore((s) => s.close);
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  if (!notice || !isAuthed) return null;
  const seeUsage = () => {
    close();
    if (navigationRef.isReady()) navigationRef.navigate('AiUsage');
  };
  return <AiLimitDialog notice={notice} onClose={close} onSeeUsage={seeUsage} />;
}
