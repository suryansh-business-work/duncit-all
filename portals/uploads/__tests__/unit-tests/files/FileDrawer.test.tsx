import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { DELETE_UPLOADED_FILE, RESCAN_UPLOADED_FILE, UPLOADED_FILE, UPLOADED_FILE_ACCESS } from '../../../src/pages/files/detail/queries';
import type { FileRow } from '../../../src/pages/files/queries';
import { fileDetail, fileRow } from '../../mocks/fixtures';
import { renderWithProviders } from '../../testkit';

const m = vi.hoisted(() => ({ manager: true, notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('../../../src/lib/roles', () => ({ useCanManageUploads: () => m.manager, useIsSuperAdmin: () => false }));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notifySuccess: m.notifySuccess,
  notifyError: m.notifyError,
}));

import FileDrawer from '../../../src/pages/files/detail/FileDrawer';

const row = fileRow() as unknown as FileRow;
const detailMock = (detail: ReturnType<typeof fileDetail> | null = fileDetail()): MockedResponse => ({
  request: { query: UPLOADED_FILE, variables: { id: 'file-1' } },
  result: { data: { uploadedFile: detail } },
  maxUsageCount: 10,
});

const renderDrawer = (mocks: MockedResponse[], onChanged = vi.fn()) => {
  const onClose = vi.fn();
  renderWithProviders(<FileDrawer row={row} onClose={onClose} onChanged={onChanged} />, { mocks });
  return { onClose, onChanged };
};

beforeEach(() => {
  m.manager = true;
  m.notifySuccess.mockReset();
  m.notifyError.mockReset();
});

describe('FileDrawer', () => {
  it('shows the preview, every field, the AI audit and the history', async () => {
    renderDrawer([detailMock()]);
    expect(screen.getByRole('dialog', { name: 'cover.jpg' })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'cover.jpg' })).toHaveAttribute('src', row.url);
    const fields = within(screen.getByTestId('uploads-file-fields'));
    expect(fields.getByText(row.url)).toBeInTheDocument();
    expect(fields.getByRole('button', { name: 'Copy the file URL' })).toBeInTheDocument();
    expect(fields.getByText('ik-123')).toBeInTheDocument();
    expect(fields.getByText('1600 × 800 px')).toBeInTheDocument();
    expect(fields.getByText('admin.duncit.com')).toBeInTheDocument();
    expect(fields.queryByText('Reason for deleting')).not.toBeInTheDocument();

    const audit = within(screen.getByTestId('uploads-audit'));
    expect(audit.getByText('Completed')).toBeInTheDocument();
    expect(audit.getByText('Low risk')).toBeInTheDocument();
    expect(audit.getByText('Allowed')).toBeInTheDocument();
    expect(audit.getByText('A pod cover with people at a cafe.')).toBeInTheDocument();
    expect(audit.getByText('1,200 ms')).toBeInTheDocument();

    const history = within(screen.getByTestId('uploads-history'));
    expect(history.getByText('Uploaded')).toBeInTheDocument();
    expect(history.getByText('Asha Rao')).toBeInTheDocument();
    expect(history.getByText(/admin\.duncit\.com · Portals/)).toBeInTheDocument();
    expect(history.getByText('Rescanned')).toBeInTheDocument();
    expect(history.getByText('Duncit')).toBeInTheDocument();
    expect(history.getByText('Asked again after a model update')).toBeInTheDocument();
  });

  it('downloads the file through its own store’s switch', async () => {
    renderDrawer([detailMock(fileDetail({ store: 'VPS', url: 'https://server.duncit.com/media/a.jpg' }))]);
    expect(await screen.findByRole('link', { name: 'Download' })).toHaveAttribute('href', 'https://server.duncit.com/media/a.jpg?download=1');
    const fields = within(screen.getByTestId('uploads-file-fields'));
    expect(fields.getByText('Launch cover')).toBeInTheDocument();
    expect(fields.getByText('abc123')).toBeInTheDocument();
    expect(fields.getByText('Public')).toBeInTheDocument();
  });

  it('previews a PDF in place', async () => {
    renderDrawer([detailMock(fileDetail({ kind: 'DOCUMENT', mime_type: 'application/pdf', scan: null }))]);
    expect(await screen.findByTitle('cover.jpg')).toHaveAttribute('src', row.url);
  });

  const accessMock = (answer: Partial<MockedResponse>): MockedResponse => ({
    request: { query: UPLOADED_FILE_ACCESS, variables: { id: 'file-1' } },
    maxUsageCount: 5,
    ...answer,
  });
  const privateDetail = () => fileDetail({ visibility: 'PRIVATE', public_url: null, scan: null });

  it('opens a private file through its signed link, and offers no public URL to copy', async () => {
    const url = 'https://server.duncit.com/upload/private/a.jpg?token=signed';
    renderDrawer([
      detailMock(privateDetail()),
      accessMock({ result: { data: { uploadedFileAccessLink: { __typename: 'UploadedFileAccessLink', url, expires_at: '2026-10-26T10:10:00.000Z' } } } }),
    ]);
    expect(await screen.findByRole('img', { name: 'cover.jpg' })).toHaveAttribute('src', url);
    expect(screen.getByText(/This file is private/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy the file URL' })).not.toBeInTheDocument();
  });

  it('says why a private file could not be opened', async () => {
    renderDrawer([detailMock(privateDetail()), accessMock({ error: new Error('This private file is opened from the screen it was sent to') })]);
    expect(await screen.findByText('This private file is opened from the screen it was sent to')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open file' })).not.toBeInTheDocument();
  });

  it('says a document is not scanned, and opens it in a new tab', async () => {
    renderDrawer([detailMock(fileDetail({ kind: 'DOCUMENT', mime_type: 'application/pdf', scan: null, width: null, height: null }, []))]);
    expect(await screen.findByText('Not scanned. The AI audit checks images only.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open file' })).toHaveAttribute('target', '_blank');
    expect(screen.queryByTestId('uploads-rescan')).not.toBeInTheDocument();
    expect(screen.getByText('No history recorded for this file.')).toBeInTheDocument();
  });

  it.each([
    ['VIDEO', 'video'],
    ['AUDIO', 'audio'],
  ])('plays a %s file in place, with controls', async (kind, tag) => {
    renderDrawer([detailMock(fileDetail({ kind, scan: null }))]);
    const preview = await screen.findByTestId('uploads-file-preview');
    const player = preview.querySelector(tag);
    expect(player).toHaveAttribute('src', row.url);
    expect(player).toHaveAttribute('controls');
    expect(player).toHaveAttribute('aria-label', 'cover.jpg');
  });

  it('says an image was never scanned, and lets a manager rescan it', async () => {
    const rescan = vi.fn(() => ({ data: { rescanUploadedFile: { __typename: 'UploadedFile', id: 'file-1' } } }));
    const { onChanged } = renderDrawer([
      detailMock(fileDetail({ scan: null })),
      { request: { query: RESCAN_UPLOADED_FILE, variables: { id: 'file-1' } }, result: rescan },
    ]);
    expect(await screen.findByText('This image has not been scanned yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('uploads-rescan'));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('The image was sent for a new AI audit.'));
    expect(rescan).toHaveBeenCalledTimes(1);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('reports a refused rescan', async () => {
    renderDrawer([
      detailMock(),
      { request: { query: RESCAN_UPLOADED_FILE, variables: { id: 'file-1' } }, error: new Error('Not allowed to rescan') },
    ]);
    fireEvent.click(await screen.findByTestId('uploads-rescan'));
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('Not allowed to rescan'));
  });

  it('asks why before deleting, then deletes with that reason', async () => {
    const remove = vi.fn(() => ({ data: { deleteUploadedFile: { __typename: 'UploadedFile', id: 'file-1', status: 'DELETED' } } }));
    const { onChanged } = renderDrawer([
      detailMock(),
      { request: { query: DELETE_UPLOADED_FILE, variables: { id: 'file-1', reason: 'Duplicate of the pod cover' } }, result: remove },
    ]);
    fireEvent.click(await screen.findByTestId('uploads-delete'));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete this file?' }));
    fireEvent.click(dialog.getByTestId('uploads-delete-confirm'));
    expect(await dialog.findByText('Enter a reason of at least 3 characters.')).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByRole('textbox', { name: /Reason/ }), { target: { value: 'Duplicate of the pod cover' } });
    fireEvent.click(dialog.getByTestId('uploads-delete-confirm'));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('File deleted'));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete this file?' })).not.toBeInTheDocument());
  });

  it('keeps the dialog open with the server’s refusal', async () => {
    renderDrawer([
      detailMock(),
      { request: { query: DELETE_UPLOADED_FILE, variables: { id: 'file-1', reason: 'Old banner' } }, error: new Error('Only uploads managers can delete') },
    ]);
    fireEvent.click(await screen.findByTestId('uploads-delete'));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete this file?' }));
    fireEvent.change(dialog.getByRole('textbox', { name: /Reason/ }), { target: { value: 'Old banner' } });
    fireEvent.click(dialog.getByTestId('uploads-delete-confirm'));
    expect(await dialog.findByText('Only uploads managers can delete')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete this file?' })).not.toBeInTheDocument());
  });

  it('shows a reader no delete or rescan', async () => {
    m.manager = false;
    renderDrawer([detailMock()]);
    await screen.findByTestId('uploads-audit');
    expect(screen.queryByTestId('uploads-delete')).not.toBeInTheDocument();
    expect(screen.queryByTestId('uploads-rescan')).not.toBeInTheDocument();
  });

  it('shows who deleted a deleted file, when and why, instead of a preview', async () => {
    renderDrawer([
      detailMock(
        fileDetail({
          status: 'DELETED',
          deleted_by: { __typename: 'MediaActor', id: 'u9', name: 'Ravi' },
          deleted_at: '2026-10-28T10:00:00.000Z',
          delete_reason: 'Duplicate',
        }),
      ),
    ]);
    expect(await screen.findByText('This file was deleted, so it can no longer be previewed.')).toBeInTheDocument();
    const fields = within(screen.getByTestId('uploads-file-fields'));
    expect(fields.getByText('Ravi')).toBeInTheDocument();
    expect(fields.getByText('Duplicate')).toBeInTheDocument();
    expect(screen.queryByTestId('uploads-delete')).not.toBeInTheDocument();
    expect(screen.queryByTestId('uploads-rescan')).not.toBeInTheDocument();
  });

  it('says the file could not load, or is no longer recorded', async () => {
    renderDrawer([{ request: { query: UPLOADED_FILE, variables: { id: 'file-1' } }, error: new Error('down') }]);
    expect(await screen.findByText('We could not load this file. Please try again.')).toBeInTheDocument();
  });

  it('says a file is no longer recorded', async () => {
    renderDrawer([detailMock(null)]);
    expect(await screen.findByText('This file is no longer recorded.')).toBeInTheDocument();
  });

  it('closes from its close button', async () => {
    const { onClose } = renderDrawer([detailMock()]);
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
