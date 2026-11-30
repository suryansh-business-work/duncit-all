import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route, useLocation } from 'react-router';
import { UPLOADED_FILES_TABLE, UPLOADS_BROWSE } from '../../../src/pages/files/queries';
import { UPLOADED_FILE } from '../../../src/pages/files/detail/queries';
import { resetTableProbe, tableProbe } from '../../mocks/table-stub';
import { fileDetail, fileRow } from '../../mocks/fixtures';
import { renderWithProviders } from '../../testkit';

const m = vi.hoisted(() => ({ manager: false, tableVars: [] as unknown[], browseVars: [] as Array<Record<string, unknown>> }));
vi.mock('../../../src/lib/roles', () => ({ useCanManageUploads: () => m.manager, useIsSuperAdmin: () => false }));
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

import FilesPage from '../../../src/pages/files/FilesPage';

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}

const tableMock: MockedResponse = {
  request: {
    query: UPLOADED_FILES_TABLE,
    variables: (vars: unknown) => {
      m.tableVars.push(vars);
      return true;
    },
  },
  result: { data: { uploadedFilesTable: { __typename: 'UploadedFilesTableResult', total: 1, page: 1, page_size: 100, rows: [fileRow()] } } },
  maxUsageCount: 10,
};

const folder = (name: string, path: string) => ({ __typename: 'UploadsFolder', name, path, files: 3, bytes: 4096 });

const browseMock: MockedResponse = {
  request: {
    query: UPLOADS_BROWSE,
    variables: (vars: Record<string, unknown>) => {
      m.browseVars.push(vars);
      return true;
    },
  },
  result: (vars: Record<string, unknown>) => ({
    data: {
      uploadsBrowse:
        vars.path === '/production'
          ? { __typename: 'UploadsBrowseResult', path: '/production', total_files: 1, folders: [], files: [fileRow()] }
          : { __typename: 'UploadsBrowseResult', path: '/', total_files: 0, folders: [folder('production', '/production')], files: [] },
    },
  }),
  maxUsageCount: 20,
};

const detailMock: MockedResponse = {
  request: { query: UPLOADED_FILE, variables: { id: 'file-1' } },
  result: { data: { uploadedFile: fileDetail() } },
  maxUsageCount: 5,
};

const renderPage = (entry = '/files') =>
  renderWithProviders(<></>, {
    mocks: [tableMock, browseMock, detailMock],
    initialEntries: [entry],
    routes: (
      <Route
        path="/files"
        element={
          <>
            <FilesPage />
            <LocationProbe />
          </>
        }
      />
    ),
  });

beforeEach(() => {
  m.manager = false;
  m.tableVars = [];
  m.browseVars = [];
  resetTableProbe();
});

describe('FilesPage', () => {
  it('opens on the table, newest first, with every store', async () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Files' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Table' })).toHaveAttribute('aria-selected', 'true');
    const row = await screen.findByTestId('row-file-1');
    expect(within(row).getByText('cover.jpg')).toBeInTheDocument();
    expect(within(row).getByText('ImageKit')).toBeInTheDocument();
    expect(within(row).getByText('Low risk')).toBeInTheDocument();
    expect(m.tableVars[0]).toMatchObject({ query: { page: 1, sort_by: 'created_at', sort_dir: 'desc' } });
  });

  it('pins the store filter on the table and keeps it in the URL', async () => {
    renderPage();
    await screen.findByTestId('row-file-1');
    fireEvent.click(screen.getByRole('button', { name: 'VPS' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('store=VPS'));
    await waitFor(() =>
      expect(m.tableVars.at(-1)).toMatchObject({ query: { filters: [{ field: 'store', op: 'eq', value: 'VPS' }] } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'All stores' }));
    await waitFor(() => expect(screen.getByTestId('location')).not.toHaveTextContent('store='));
  });

  it('switches to the file manager through the URL-backed view tabs', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'File manager' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('view=grid'));
    expect(await screen.findByTestId('uploads-file-manager')).toBeInTheDocument();
    expect(screen.queryByTestId('table-uploads-files')).not.toBeInTheDocument();
  });

  it('walks into a folder and back up through the breadcrumb', async () => {
    renderPage('/files?view=grid&store=IMAGEKIT');
    fireEvent.click(await screen.findByTestId('uploads-folder-/production'));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('path=%2Fproduction'));
    expect(await screen.findByTestId('uploads-file-file-1')).toBeInTheDocument();
    expect(m.browseVars.at(-1)).toEqual({ path: '/production', store: 'IMAGEKIT', search: null });
    const crumbs = within(screen.getByRole('navigation', { name: 'Folder path' }));
    expect(crumbs.getByText('production')).toHaveAttribute('aria-current', 'page');
    fireEvent.click(crumbs.getByRole('button', { name: 'All folders' }));
    expect(await screen.findByTestId('uploads-folder-/production')).toBeInTheDocument();
    expect(screen.getByTestId('location')).not.toHaveTextContent('path=');
  });

  it('opens the same details drawer from a table row and from a file card', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'open-file-1' }));
    expect(screen.getByRole('dialog', { name: 'cover.jpg' })).toBeInTheDocument();
    expect(await screen.findByText('ik-123')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('tab', { name: 'File manager' }));
    fireEvent.click(await screen.findByTestId('uploads-folder-/production'));
    fireEvent.click(await screen.findByTestId('uploads-file-file-1'));
    expect(screen.getByRole('dialog', { name: 'cover.jpg' })).toBeInTheDocument();
  });

  it('says a folder is empty, and that a search found nothing', async () => {
    const empty: MockedResponse = {
      request: { query: UPLOADS_BROWSE, variables: () => true },
      result: { data: { uploadsBrowse: { __typename: 'UploadsBrowseResult', path: '/', total_files: 0, folders: [], files: [] } } },
      maxUsageCount: 10,
    };
    renderWithProviders(<FilesPage />, { mocks: [empty], initialEntries: ['/files?view=grid'] });
    expect(await screen.findByText('This folder is empty.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search this folder' }), { target: { value: 'banner' } });
    expect(await screen.findByText('Nothing in this folder matches your search.')).toBeInTheDocument();
  });

  it('says the folder could not load, and tries again', async () => {
    const failed: MockedResponse = { request: { query: UPLOADS_BROWSE, variables: () => true }, error: new Error('down') };
    renderWithProviders(<FilesPage />, { mocks: [failed, browseMock], initialEntries: ['/files?view=grid'] });
    expect(await screen.findByText('We could not load this. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('uploads-folder-/production')).toBeInTheDocument();
  });

  it('lists the columns a reader can filter by', async () => {
    renderPage();
    await screen.findByTestId('row-file-1');
    const fields = tableProbe.columns.map((column) => column.field);
    expect(fields).toEqual(expect.arrayContaining(['store', 'kind', 'status', 'source', 'surface', 'size_bytes', 'created_at', 'scan']));
  });
});
