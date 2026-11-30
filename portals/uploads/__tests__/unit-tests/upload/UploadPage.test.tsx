import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CREATE_UPLOAD_LINK, IMPORT_UPLOAD_FROM_URL, UPLOADS_STORAGE } from '../../../src/pages/upload/queries';
import { dashboard } from '../../mocks/fixtures';
import { renderWithProviders, stubClipboard } from '../../testkit';

const m = vi.hoisted(() => ({
  manager: true,
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  send: vi.fn(),
}));
vi.mock('../../../src/lib/roles', () => ({ useCanManageUploads: () => m.manager, useIsSuperAdmin: () => false }));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notifySuccess: m.notifySuccess,
  notifyError: m.notifyError,
}));
// The shared uploader streams through XHR; the stand-in answers as the upload route would.
vi.mock('@duncit/media-picker', async (io) => ({
  ...(await io<typeof import('@duncit/media-picker')>()),
  uploadFileWithTicket: m.send,
}));

import UploadPage from '../../../src/pages/upload/UploadPage';

const LINK = {
  __typename: 'UploadLink',
  upload_url: 'https://server.duncit.com/upload?ticket=abc&fileName=a.jpg',
  expires_at: '2026-10-26T10:10:00.000Z',
  max_bytes: 100 * 1024 ** 2,
  curl_example: 'curl -F "file=@photo.jpg" "https://server.duncit.com/upload?ticket=abc"',
};
const stored = (over: Record<string, unknown> = {}) => ({
  __typename: 'StoredUpload',
  id: 'f1',
  public_url: 'https://server.duncit.com/media/a.jpg',
  storage: 'VPS',
  visibility: 'PUBLIC',
  file_name: 'a.jpg',
  duplicate: false,
  ...over,
});
const { by_store, disk } = dashboard();
const storageMock = (over: Partial<MockedResponse> = {}): MockedResponse => ({
  request: { query: UPLOADS_STORAGE },
  result: { data: { uploadsDashboard: { __typename: 'UploadsDashboard', by_store, disk } } },
  maxUsageCount: 5,
  ...over,
});

/** Every variable a link is asked with, in order. */
const asked: Record<string, unknown>[] = [];
const linkMock = (): MockedResponse => ({
  request: { query: CREATE_UPLOAD_LINK, variables: () => true },
  result: (variables) => {
    asked.push(variables);
    return { data: { createUploadLink: LINK } };
  },
  maxUsageCount: 10,
});
const renderPage = (mocks: MockedResponse[] = []) => renderWithProviders(<UploadPage />, { mocks: [storageMock(), ...mocks] });
const picture = (name = 'a.jpg') => new File(['bytes'], name, { type: 'image/jpeg' });
const drop = (...files: File[]) => fireEvent.drop(screen.getByTestId('uploads-drop-zone'), { dataTransfer: { files } });
const setFolder = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Folder' }), { target: { value } });

beforeEach(() => {
  m.manager = true;
  asked.length = 0;
  m.notifySuccess.mockReset();
  m.notifyError.mockReset();
  m.send.mockReset();
  m.send.mockResolvedValue(stored());
});

describe('uploading from this device', () => {
  it('sends a dropped file where the page says, and shows its permanent URL to copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    renderPage([linkMock()]);
    setFolder(' marketing/banners ');
    fireEvent.click(screen.getByTestId('uploads-storage-VPS'));
    expect(screen.getByText(/Straight to the VPS/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: ' Diwali banner ' } });
    drop(picture());

    const result = within(await screen.findByTestId('uploads-store-result'));
    expect(asked).toEqual([
      { folder: 'marketing/banners', file_name: 'a.jpg', surface: 'PORTALS', mime_type: 'image/jpeg', storage: 'VPS', visibility: 'PUBLIC', description: 'Diwali banner' },
    ]);
    // The link is spent by the uploader; what is shown is where the file now lives.
    expect(m.send).toHaveBeenCalledWith(expect.any(File), { uploadUrl: 'https://server.duncit.com/upload', ticket: 'abc' }, expect.any(Function));
    expect(result.getByText('Stored on VPS')).toBeInTheDocument();
    expect(result.getByText('https://server.duncit.com/media/a.jpg')).toBeInTheDocument();
    fireEvent.click(result.getByRole('button', { name: 'Copy the file URL' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://server.duncit.com/media/a.jpg'));
  });

  it('takes several files from the picker, and shows each one’s progress', async () => {
    let finish: (value: unknown) => void = () => undefined;
    m.send.mockImplementation((_file: File, _pass: unknown, onProgress: (pct: number) => void) => {
      onProgress(42);
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    renderPage([linkMock()]);
    fireEvent.change(screen.getByTestId('uploads-file-input'), { target: { files: [picture('one.jpg'), picture('two.jpg')] } });
    expect(await screen.findAllByText(/42% of/)).toHaveLength(2);
    expect(screen.getByRole('progressbar', { name: 'one.jpg' })).toHaveAttribute('aria-valuenow', '42');
    expect(screen.queryByRole('button', { name: 'Clear finished' })).not.toBeInTheDocument();
    finish(stored());
    expect(await screen.findByTestId('uploads-queue-DONE')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear finished' }));
    expect(screen.queryByTestId('uploads-queue-DONE')).not.toBeInTheDocument();
    expect(screen.getByTestId('uploads-queue-UPLOADING')).toBeInTheDocument();
  });

  it('says why a file failed, and sends it again with the choices it was first sent with', async () => {
    m.send.mockRejectedValueOnce(new Error('The content is PDF, but the name ends in .jpg.'));
    renderPage([linkMock()]);
    setFolder('first');
    drop(picture());
    expect(await screen.findByText('The content is PDF, but the name ends in .jpg.')).toBeInTheDocument();
    setFolder('second');
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(await screen.findByTestId('uploads-queue-DONE')).toBeInTheDocument();
    expect(asked.map((variables) => variables.folder)).toEqual(['first', 'first']);
    expect(screen.queryByText(/the name ends in/)).not.toBeInTheDocument();
  });

  it('says the server refused a link', async () => {
    renderPage([{ request: { query: CREATE_UPLOAD_LINK, variables: () => true }, error: new Error('You have 25 uploads waiting.') }]);
    drop(picture());
    expect(await screen.findByText('You have 25 uploads waiting.')).toBeInTheDocument();
    expect(m.send).not.toHaveBeenCalled();
  });

  it('shows a private file no public URL, and names a duplicate', async () => {
    m.send.mockResolvedValueOnce(stored({ visibility: 'PRIVATE', public_url: null })).mockResolvedValueOnce(stored({ duplicate: true }));
    renderPage([linkMock()]);
    fireEvent.click(screen.getByTestId('uploads-visibility-PRIVATE'));
    drop(picture());
    expect(await screen.findByText('Stored privately. Open it from Files.')).toBeInTheDocument();
    expect(asked[0]).toMatchObject({ visibility: 'PRIVATE', description: null });
    fireEvent.click(screen.getByTestId('uploads-visibility-PUBLIC'));
    drop(picture('again.jpg'));
    expect(await screen.findByText(/This exact file was already here/)).toBeInTheDocument();
  });

  it('opens the picker from the keyboard, marks itself while dragged over, and ignores an empty drop', () => {
    renderPage();
    const zone = screen.getByRole('button', { name: /Drop files here, or press/ });
    const open = vi.spyOn(screen.getByTestId('uploads-file-input'), 'click');
    fireEvent.keyDown(zone, { key: 'Enter' });
    fireEvent.keyDown(zone, { key: ' ' });
    fireEvent.keyDown(zone, { key: 'a' });
    expect(open).toHaveBeenCalledTimes(2);
    fireEvent.click(zone);
    expect(open).toHaveBeenCalledTimes(3);
    fireEvent.dragOver(zone);
    fireEvent.dragLeave(zone);
    drop();
    fireEvent.change(screen.getByTestId('uploads-file-input'), { target: { files: [] } });
    expect(m.send).not.toHaveBeenCalled();
  });

  it('keeps one choice picked', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('uploads-storage-AUTO'));
    expect(screen.getByTestId('uploads-storage-AUTO')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('VPS storage', () => {
  it('shows what is used, what uploads take, and what is left above the reserve', async () => {
    renderPage();
    const card = within(await screen.findByTestId('uploads-storage'));
    expect(card.getByText(/60 GB of 100 GB used \(60%\)/)).toBeInTheDocument();
    expect(card.getByText(/34 uploaded files use 2 GB/)).toBeInTheDocument();
    expect(card.getByText(/30 GB available for uploads · 10 GB is always kept free/)).toBeInTheDocument();
  });

  it('copes with a volume that could not be measured, and with no answer at all', async () => {
    const none = { __typename: 'UploadsDiskUsage', total_bytes: 0, free_bytes: 0, used_by_media_bytes: 0, reserve_bytes: 0 };
    const { unmount } = renderWithProviders(<UploadPage />, {
      mocks: [storageMock({ result: { data: { uploadsDashboard: { __typename: 'UploadsDashboard', by_store: [], disk: none } } } })],
    });
    expect(within(await screen.findByTestId('uploads-storage')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    unmount();
    renderWithProviders(<UploadPage />, { mocks: [{ request: { query: UPLOADS_STORAGE }, error: new Error('down') }] });
    expect(await screen.findByText('We could not load this. Please try again.')).toBeInTheDocument();
  });
});

describe('a one-time link', () => {
  it('is created for the folder and store, and copied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    renderPage([linkMock()]);
    fireEvent.click(screen.getByTestId('uploads-storage-IMAGEKIT'));
    fireEvent.click(screen.getByTestId('uploads-create-link'));
    const result = within(await screen.findByTestId('uploads-link-result'));
    expect(asked[0]).toEqual({ folder: 'uploads', file_name: null, surface: 'PORTALS', mime_type: null, storage: 'IMAGEKIT', visibility: 'PUBLIC', description: null });
    expect(result.getByText(LINK.upload_url)).toBeInTheDocument();
    expect(result.getByText(LINK.curl_example)).toBeInTheDocument();
    expect(result.getByText(/up to 100 MB/)).toBeInTheDocument();

    fireEvent.click(result.getByRole('button', { name: 'Copy the upload link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK.upload_url));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('Copied'));
    fireEvent.click(result.getByRole('button', { name: 'Copy the curl command' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK.curl_example));
  });

  it('says it could not be created', async () => {
    renderPage([{ request: { query: CREATE_UPLOAD_LINK, variables: () => true }, error: new Error('Sign in again') }]);
    fireEvent.click(screen.getByTestId('uploads-create-link'));
    expect(await screen.findByText('Sign in again')).toBeInTheDocument();
    expect(screen.queryByTestId('uploads-link-result')).not.toBeInTheDocument();
  });
});

describe('importing a link', () => {
  it('validates the link before asking the server', async () => {
    renderPage();
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    expect(await screen.findByText('Enter the link to the file.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'ftp://example.com/a.jpg' } });
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    expect(await screen.findByText('Enter a full https link, for example https://example.com/photo.jpg.')).toBeInTheDocument();
  });

  it('stores it where the page says, and shows where it landed', async () => {
    const variables = { url: 'https://example.com/clip.mp4', folder: 'reels', file_name: null, storage: 'VPS', visibility: 'PUBLIC', description: null };
    const imported = vi.fn(() => ({ data: { importUploadFromUrl: stored({ file_name: 'clip.mp4' }) } }));
    renderPage([{ request: { query: IMPORT_UPLOAD_FROM_URL, variables }, result: imported }]);
    setFolder('reels');
    fireEvent.click(screen.getByTestId('uploads-storage-VPS'));
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'https://example.com/clip.mp4' } });
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('File imported'));
    expect(imported).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Stored on VPS')).toBeInTheDocument();
  });

  it('shows the server’s refusal', async () => {
    renderPage([{ request: { query: IMPORT_UPLOAD_FROM_URL, variables: () => true }, error: new Error('That host is not public') }]);
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'https://10.0.0.1.example/a.jpg' } });
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    expect(await screen.findByText('That host is not public')).toBeInTheDocument();
    expect(m.notifySuccess).not.toHaveBeenCalled();
  });
});

it('gives a reader no import and no store choice, which only the uploads managers have', () => {
  m.manager = false;
  renderPage();
  expect(screen.queryByTestId('uploads-import-submit')).not.toBeInTheDocument();
  expect(screen.queryByTestId('uploads-storage-VPS')).not.toBeInTheDocument();
  expect(screen.getByTestId('uploads-create-link')).toBeInTheDocument();
});
