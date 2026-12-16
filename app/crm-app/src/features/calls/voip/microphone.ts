import { PermissionsAndroid, Platform } from 'react-native';

/**
 * The microphone for a call talked from the app. Android asks here, before the
 * call is placed (the calling page can only use what the app holds); iOS asks
 * by itself the first time the page opens the microphone.
 */
export async function ensureMicrophone(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}
