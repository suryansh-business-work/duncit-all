import { act, renderHook } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import { logs } from '@duncit/logs';

import { useAskAttachments } from '@/components/ask-duncit/useAskAttachments';
import { useUploadLimits } from '@/hooks/useUploadLimits';
import { uploadToImagekitDirect } from '@/services/imagekit-upload';

/** Picking a file for Ask Duncit: every way it can fail says so, none throws. */

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('@/hooks/useUploadLimits', () => ({ useUploadLimits: jest.fn() }));
jest.mock('@/services/imagekit-upload', () => ({ uploadToImagekitDirect: jest.fn() }));

const picker = DocumentPicker.getDocumentAsync as unknown as jest.Mock;
const upload = uploadToImagekitDirect as unknown as jest.Mock;
const tooLarge = jest.fn();
const onError = jest.fn();
const picked = (over: Record<string, unknown> = {}) => ({
  canceled: false,
  assets: [{ uri: 'file:///a.pdf', name: 'a.pdf', mimeType: 'application/pdf', size: 12, ...over }],
});

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  jest.mocked(useUploadLimits).mockReturnValue({ tooLarge } as never);
  picker.mockReset().mockResolvedValue(picked());
  upload.mockReset().mockResolvedValue('https://ik.test/a.pdf');
  tooLarge.mockReset().mockReturnValue(null);
  onError.mockReset();
});
afterEach(() => {
  warn.mockRestore();
});

const pick = async (max = 2) => {
  const hook = renderHook(() => useAskAttachments(max, onError));
  await act(async () => hook.result.current.pick());
  return hook;
};

describe('useAskAttachments', () => {
  it('uploads the picked file, and lets it be taken off or cleared', async () => {
    const { result } = await pick();
    expect(result.current.items).toEqual([
      {
        url: 'https://ik.test/a.pdf',
        kind: 'PDF',
        name: 'a.pdf',
        mime: 'application/pdf',
        size: 12,
      },
    ]);
    expect(onError).toHaveBeenLastCalledWith(null);
    act(() => result.current.remove('https://ik.test/a.pdf'));
    expect(result.current.items).toEqual([]);
    await act(async () => result.current.pick());
    act(() => result.current.clear());
    expect(result.current.items).toEqual([]);
  });

  it.each([
    ['image/png', 'IMAGE'],
    ['text/csv', 'FILE'],
    [undefined, 'FILE'],
  ])('files a %s as %s, with no size when the phone gives none', async (mimeType, kind) => {
    picker.mockResolvedValue(picked({ mimeType, size: undefined }));
    const { result } = await pick();
    expect(result.current.items[0]).toMatchObject({ kind, size: 0 });
  });

  it('puts back the files of an unsent message, unless others were picked since', async () => {
    const { result } = await pick();
    const held = result.current.items;
    act(() => result.current.clear());
    act(() => result.current.restore(held));
    expect(result.current.items).toEqual(held);
    act(() =>
      result.current.restore([{ url: 'https://ik.test/old.pdf', kind: 'PDF', name: 'old' }]),
    );
    expect(result.current.items).toEqual(held);
  });

  it('keeps no more files than allowed', async () => {
    const { result } = await pick(1);
    await act(async () => result.current.pick());
    expect(result.current.items).toHaveLength(1);
  });

  it('does nothing when the picker is closed without a file', async () => {
    picker.mockResolvedValue({ canceled: true, assets: null });
    await pick();
    expect(upload).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('says why a file is too large, without uploading it', async () => {
    tooLarge.mockReturnValue('Too large');
    await pick();
    expect(onError).toHaveBeenCalledWith('Too large');
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ['the picker breaks', () => picker.mockRejectedValue(new Error('picker gone'))],
    ['the upload fails', () => upload.mockRejectedValue(new Error('offline'))],
  ])('says the file could not be added when %s', async (_name, breakIt) => {
    breakIt();
    const { result } = await pick();
    expect(onError).toHaveBeenLastCalledWith(expect.any(String));
    expect(result.current.items).toEqual([]);
    expect(result.current.uploading).toBe(false);
  });
});
