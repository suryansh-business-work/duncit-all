import { fireEvent, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { logs } from '@duncit/logs';

import { STORAGE_KEYS } from '@/services/secure-storage';
import { renderWithTheme } from '@/test-utils';
import { RecordingSourceCard } from '../RecordingSourceCard';

const mockPhone = {
  diagnostics: jest.fn(),
  pickRecordingFolder: jest.fn(),
  recordingFolderAccess: jest.fn(),
  releaseRecordingFolder: jest.fn(),
};
const mockNative = { present: true };
jest.mock('crm-telephony', () => ({
  get CrmTelephony() {
    return mockNative.present ? mockPhone : null;
  },
}));

/** Settings › Call recording source: Automatic, a make picked by hand, or a recorder app's folder. */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const saved = () => JSON.parse(store.get(STORAGE_KEYS.recordingSource) ?? 'null') as unknown;

const choose = async (value: string) => {
  fireEvent.press(await screen.findByTestId('recording-source-picker'));
  fireEvent.press(screen.getByTestId(`recording-source-picker-${value}`));
};

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
  mockNative.present = true;
  mockPhone.diagnostics.mockReturnValue({
    manufacturer: 'samsung',
    dialerPackage: 'com.samsung.android.dialer',
  });
  mockPhone.recordingFolderAccess.mockReturnValue(true);
});

it('starts on Automatic for this phone’s make and says where it looks', async () => {
  renderWithTheme(<RecordingSourceCard />);
  expect(await screen.findByText('Automatic (Samsung Phone)')).toBeOnTheScreen();
  expect(screen.getByTestId('recording-source-where')).toHaveTextContent(
    'Looks in: Recordings/Call/, Call/',
  );
  expect(screen.getByTestId('recording-source-choose')).toHaveTextContent('Choose folder');
});

it('on a make it does not know, looks everywhere', async () => {
  mockPhone.diagnostics.mockReturnValue({ manufacturer: 'Lava', dialerPackage: '' });
  renderWithTheme(<RecordingSourceCard />);
  expect(await screen.findByText('Automatic')).toBeOnTheScreen();
  expect(screen.getByTestId('recording-source-where')).toHaveTextContent(
    'Looks for call recordings anywhere on the phone.',
  );
});

it('saves a make picked by hand and looks in that make’s folders', async () => {
  renderWithTheme(<RecordingSourceCard />);
  await choose('VIVO');
  expect(await screen.findByTestId('recording-source-note')).toHaveTextContent(
    'Saved. Waiting recordings are looked for again on the next sync.',
  );
  expect(saved()).toEqual({ mode: 'BRAND', brand: 'VIVO' });
  expect(screen.getByTestId('recording-source-where')).toHaveTextContent(
    'Looks in: Recordings/Record/Call/, Record/Call/',
  );
});

it('says plainly that Google Phone recordings cannot be read, and points to the call line', async () => {
  renderWithTheme(<RecordingSourceCard />);
  await choose('GOOGLE');
  expect(await screen.findByTestId('recording-source-private')).toHaveTextContent(
    /Call through the CRM call line/,
  );
  expect(screen.queryByTestId('recording-source-where')).toBeNull();
});

it('back on Automatic after a make was picked', async () => {
  store.set(STORAGE_KEYS.recordingSource, JSON.stringify({ mode: 'BRAND', brand: 'XIAOMI' }));
  renderWithTheme(<RecordingSourceCard />);
  await choose('AUTO');
  expect(await screen.findByTestId('recording-source-note')).toBeOnTheScreen();
  expect(saved()).toEqual({ mode: 'AUTO' });
});

it('picks a recorder app’s folder, opening the picker in the make’s recorder folder', async () => {
  mockPhone.pickRecordingFolder.mockResolvedValue({
    uri: 'content://tree/rec',
    label: 'ACRPhone/Recordings',
  });
  renderWithTheme(<RecordingSourceCard />);
  await choose('FOLDER');
  expect(await screen.findByTestId('recording-source-folder')).toHaveTextContent(
    'Folder: ACRPhone/Recordings',
  );
  expect(mockPhone.pickRecordingFolder).toHaveBeenCalledWith('Recordings/Call');
  expect(saved()).toEqual({
    mode: 'FOLDER',
    uri: 'content://tree/rec',
    label: 'ACRPhone/Recordings',
  });
  expect(screen.getByTestId('recording-source-choose')).toHaveTextContent('Change folder');
});

it('opens Change folder in the phone’s own recorder folder while a folder is picked', async () => {
  store.set(
    STORAGE_KEYS.recordingSource,
    JSON.stringify({ mode: 'FOLDER', uri: 'content://tree/rec', label: 'Rec' }),
  );
  mockPhone.pickRecordingFolder.mockResolvedValue(null);
  renderWithTheme(<RecordingSourceCard />);
  fireEvent.press(await screen.findByTestId('recording-source-choose'));
  expect(mockPhone.pickRecordingFolder).toHaveBeenCalledWith('Recordings/Call');
  expect(await screen.findByTestId('recording-source-note')).toBeOnTheScreen();
  expect(saved()).toEqual({ mode: 'FOLDER', uri: 'content://tree/rec', label: 'Rec' });
});

it('keeps the current choice when the person backs out of the folder picker', async () => {
  mockPhone.pickRecordingFolder.mockResolvedValue(null);
  renderWithTheme(<RecordingSourceCard />);
  fireEvent.press(await screen.findByTestId('recording-source-choose'));
  expect(await screen.findByTestId('recording-source-note')).toHaveTextContent(
    'No folder chosen. The recorder setting is unchanged.',
  );
  expect(saved()).toBeNull();
});

it('says so when the folder picker cannot open', async () => {
  const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
  mockPhone.pickRecordingFolder.mockRejectedValue(new Error('ERR_NO_ACTIVITY'));
  renderWithTheme(<RecordingSourceCard />);
  fireEvent.press(await screen.findByTestId('recording-source-choose'));
  expect(await screen.findByTestId('recording-source-note')).toHaveTextContent(
    'The folder could not be opened. Try again.',
  );
  expect(warn).toHaveBeenCalledWith('crm-app/RecordingSource', 'pick', expect.anything());
  warn.mockRestore();
});

it('says so when the choice cannot be saved', async () => {
  const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
  (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(new Error('keystore'));
  renderWithTheme(<RecordingSourceCard />);
  await choose('OPPO');
  expect(await screen.findByTestId('recording-source-note')).toHaveTextContent(
    'The choice could not be saved. Try again.',
  );
  warn.mockRestore();
});

it('asks for the folder again once Android no longer lets the app read it', async () => {
  store.set(
    STORAGE_KEYS.recordingSource,
    JSON.stringify({ mode: 'FOLDER', uri: 'content://tree/rec', label: 'Rec' }),
  );
  mockPhone.recordingFolderAccess.mockReturnValue(false);
  renderWithTheme(<RecordingSourceCard />);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Duncit CRM can no longer read this folder. Choose it again.',
  );
  expect(mockPhone.recordingFolderAccess).toHaveBeenCalledWith('content://tree/rec');
});

it('shows Automatic when the saved choice cannot be read', async () => {
  const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
  (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error('keystore'));
  renderWithTheme(<RecordingSourceCard />);
  expect(await screen.findByText('Automatic (Samsung Phone)')).toBeOnTheScreen();
  expect(warn).toHaveBeenCalledWith('crm-app/RecordingSource', 'read', expect.anything());
  warn.mockRestore();
});

it('is not shown on a phone without the call features', async () => {
  mockNative.present = false;
  renderWithTheme(<RecordingSourceCard />);
  await Promise.resolve();
  expect(screen.queryByTestId('recording-source-card')).toBeNull();
});
