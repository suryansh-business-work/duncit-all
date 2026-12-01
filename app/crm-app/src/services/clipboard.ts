import * as Clipboard from 'expo-clipboard';

import { haptics } from '@/services/haptics';

/** Put text on the clipboard, with the tick a phone gives for it. False when the system refused. */
export async function copyText(text: string): Promise<boolean> {
  const copied = await Clipboard.setStringAsync(text);
  if (copied) haptics.success();
  return copied;
}
