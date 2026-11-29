import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CREATE_UPLOAD_LINK, IMPORT_UPLOAD_FROM_URL } from '../../../src/pages/upload/queries';
import { renderWithProviders, stubClipboard } from '../../testkit';

const m = vi.hoisted(() => ({
  manager: true,
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  field: null as null | { folder: string; strategy: string; accept: string; onChange: (urls: string[]) => void },
}));
vi.mock('../../../src/lib/roles', () => ({ useCanManageUploads: () => m.manager, useIsSuperAdmin: () => false }));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notifySuccess: m.notifySuccess,
  notifyError: m.notifyError,
}));
// The shared uploader streams to the server through XHR; the stand-in hands the
// page the URLs an upload would have answered with, and records what it was given.
vi.mock('@duncit/media-picker', async (io) => ({
  ...(await io<typeof import('@duncit/media-picker')>()),
  AttachmentUploadField: (props: { folder: string; strategy: string; accept: string; onChange: (urls: string[]) => void }) => {
    m.field = props;
    return <div data-testid="attachment-field" />;
  },
}));

import UploadPage from '../../../src/pages/upload/UploadPage';

const LINK = {
  __typename: 'UploadLink',
  upload_url: 'https://server.duncit.com/upload/once?ticket=abc',
  expires_at: '2026-10-26T10:10:00.000Z',
  max_bytes: 100 * 1024 ** 2,
  curl_example: 'curl -F "file=@photo.jpg" "https://server.duncit.com/upload/once?ticket=abc"',
};

beforeEach(() => {
  m.manager = true;
  m.field = null;
  m.notifySuccess.mockReset();
  m.notifyError.mockReset();
});

describe('UploadPage', () => {
  it('hands the shared streaming uploader the chosen folder, and shows where each file landed', async () => {
    renderWithProviders(<UploadPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Upload' })).toBeInTheDocument();
    expect(m.field).toMatchObject({ folder: 'uploads', strategy: 'direct' });
    expect(m.field?.accept).toContain('audio/*');

    fireEvent.change(screen.getByRole('textbox', { name: 'Folder' }), { target: { value: ' marketing/banners ' } });
    expect(m.field?.folder).toBe('marketing/banners');
    fireEvent.change(screen.getByRole('textbox', { name: 'Folder' }), { target: { value: '   ' } });
    expect(m.field?.folder).toBe('uploads');

    act(() => m.field?.onChange(['https://ik.imagekit.io/duncit/a.jpg', 'http://localhost:2001/media/big.mp4']));
    const results = await screen.findAllByTestId('uploads-store-result');
    expect(within(results[0]).getByText('Stored on ImageKit')).toBeInTheDocument();
    expect(within(results[1]).getByText('Stored on VPS')).toBeInTheDocument();
  });

  it('creates a one-time upload link for the folder and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    const created = vi.fn(() => ({ data: { createUploadLink: LINK } }));
    renderWithProviders(<UploadPage />, {
      mocks: [{ request: { query: CREATE_UPLOAD_LINK, variables: { folder: 'uploads', file_name: null, surface: 'PORTALS' } }, result: created }],
    });
    fireEvent.click(screen.getByTestId('uploads-create-link'));
    const result = within(await screen.findByTestId('uploads-link-result'));
    expect(result.getByText(LINK.upload_url)).toBeInTheDocument();
    expect(result.getByText(LINK.curl_example)).toBeInTheDocument();
    expect(result.getByText(/up to 100 MB/)).toBeInTheDocument();

    fireEvent.click(result.getByRole('button', { name: 'Copy the upload link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK.upload_url));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('Copied'));
    fireEvent.click(result.getByRole('button', { name: 'Copy the curl command' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK.curl_example));
  });

  it('says the link could not be created', async () => {
    renderWithProviders(<UploadPage />, {
      mocks: [{ request: { query: CREATE_UPLOAD_LINK, variables: () => true }, error: new Error('Sign in again') }],
    });
    fireEvent.click(screen.getByTestId('uploads-create-link'));
    expect(await screen.findByText('Sign in again')).toBeInTheDocument();
    expect(screen.queryByTestId('uploads-link-result')).not.toBeInTheDocument();
  });

  it('validates the import link before asking the server', async () => {
    renderWithProviders(<UploadPage />);
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    expect(await screen.findByText('Enter the link to the file.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'ftp://example.com/a.jpg' } });
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    expect(await screen.findByText('Enter a full https link, for example https://example.com/photo.jpg.')).toBeInTheDocument();
  });

  it('imports a link into the folder and shows where it landed', async () => {
    const imported = vi.fn(() => ({
      data: { importUploadFromUrl: { __typename: 'UploadedImage', url: 'http://localhost:2001/media/clip.mp4', fileId: 'vps:clip.mp4' } },
    }));
    const mock: MockedResponse = {
      request: { query: IMPORT_UPLOAD_FROM_URL, variables: { url: 'https://example.com/clip.mp4', folder: 'reels', file_name: null } },
      result: imported,
    };
    renderWithProviders(<UploadPage />, { mocks: [mock] });
    fireEvent.change(screen.getByRole('textbox', { name: 'Folder' }), { target: { value: 'reels' } });
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'https://example.com/clip.mp4' } });
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('File imported'));
    expect(imported).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Stored on VPS')).toBeInTheDocument();
  });

  it('shows the server’s refusal of an import', async () => {
    renderWithProviders(<UploadPage />, {
      mocks: [{ request: { query: IMPORT_UPLOAD_FROM_URL, variables: () => true }, error: new Error('That host is not public') }],
    });
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'https://10.0.0.1.example/a.jpg' } });
    fireEvent.click(screen.getByTestId('uploads-import-submit'));
    expect(await screen.findByText('That host is not public')).toBeInTheDocument();
    expect(m.notifySuccess).not.toHaveBeenCalled();
  });

  it('shows a reader no import, which only the uploads managers may run', () => {
    m.manager = false;
    renderWithProviders(<UploadPage />);
    expect(screen.queryByTestId('uploads-import-submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('uploads-create-link')).toBeInTheDocument();
  });
});
