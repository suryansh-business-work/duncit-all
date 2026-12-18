import type { StrategicAction } from '@/features/strategic/useStrategicAction';
import { TabAlert } from '../TabAlert';

/** What the last action of this section came to, until it is closed or the next one starts. */
export function ActionNotice({
  action,
  testID,
}: Readonly<{ action: StrategicAction; testID: string }>) {
  if (!action.notice) return null;
  return (
    <TabAlert tone={action.notice.tone} onClose={action.dismiss} testID={testID}>
      {action.notice.message}
    </TabAlert>
  );
}
