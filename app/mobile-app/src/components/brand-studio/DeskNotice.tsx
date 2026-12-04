import { Text } from 'tamagui';

/** What the last action did — said in place, since the app has no toast. */
export interface DeskNoticeValue {
  tone: 'success' | 'error';
  text: string;
}

/** The last action's outcome: a polite status on success, an alert on failure. */
export function DeskNotice({
  notice,
  testID,
}: Readonly<{ notice: DeskNoticeValue | null; testID: string }>) {
  if (!notice) return null;
  const success = notice.tone === 'success';
  return (
    <Text
      role={success ? 'status' : 'alert'}
      fontSize={13}
      color={success ? '$success' : '$danger'}
      testID={testID}
    >
      {notice.text}
    </Text>
  );
}
