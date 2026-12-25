import { Platform } from 'react-native';

/**
 * Whether the date picker has to be drawn by the app. Android opens its own
 * dialog from a function call; iOS has no such call (the library's
 * `DateTimePickerAndroid` only warns there), so its picker sits in a sheet.
 */
export const opensInSheet = () => Platform.OS === 'ios';
