import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import type { EnvEntryFormValues } from '../../src/pages/environment/env-entry';
import { makeEnvCategoryDef, makeEnvEntry } from '../mocks/env-entry.mock';

// The category tabs keep their selection in the URL (useTabParam), so every page needs a router.
const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

// ---- Apollo -------------------------------------------------------------
const a = vi.hoisted(() => ({
  queryData: undefined as unknown,
  run: vi.fn(),
  mutLoading: false,
  clientQuery: vi.fn(),
  refetchQueries: vi.fn(),
}));

// The emailed-code gate in front of the page: this session is already unlocked.
vi.mock('../../src/pages/environment/access-gate/useEnvAccess', () => ({
  useEnvAccess: () => ({
    access: { unlocked: true, expires_at: '2026-10-20T12:00:00.000Z', sent_to: 'ad***@duncit.com' },
    loading: false,
    error: undefined,
    retry: vi.fn(),
    pending: null,
    sending: false,
    verifying: false,
    locking: false,
    send: vi.fn(),
    verify: vi.fn(),
    lock: vi.fn(),
  }),
}));
vi.mock('@apollo/client/react', async (io) => {
  const actual = await io<typeof import('@apollo/client/react')>();
  return {
    ...actual,
    useQuery: () => ({ data: a.queryData }),
    useMutation: () => [a.run, { loading: a.mutLoading }] as const,
    useApolloClient: () => ({ query: a.clientQuery, refetchQueries: a.refetchQueries }),
  };
});

// ---- Hoisted mock state (referenced inside vi.mock factories) -----------
const m = vi.hoisted(() => ({
  notify: vi.fn(),
  confirmMock: vi.fn(),
  refetchSpy: vi.fn(),
  assignRefetch: true,
}));
const { notify, confirmMock, refetchSpy } = m;
const st = m;

// The sample entry is a typed factory value referenced only inside the deferred
// stub bodies below, so a module-scope const is safe under vi.mock hoisting.
const sample = makeEnvEntry({ id: 'ent1', name: 'SMTP One', category: 'EMAIL', assigned_portals: ['crm'], config: [{ key: 'host', value: 'smtp' }] });

vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notify: m.notify, useConfirm: () => m.confirmMock }));
vi.mock('@duncit/utils', async (io) => ({ ...(await io<typeof import('@duncit/utils')>()), parseApiError: (e: unknown) => (e instanceof Error ? e.message : 'err') }));
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: () => vi.fn(),
  tableQueryToGql: (q: unknown) => q,
}));

vi.mock('../../src/pages/environment/EnvEntriesTable', () => ({
  default: (p: {
    refetchRef: { current: (() => void) | null };
    toolbarActions?: React.ReactNode;
    onEdit: (e: typeof sample) => void;
    onDelete: (e: typeof sample) => void;
    onSetDefault: (e: typeof sample) => void;
    onTest: (e: typeof sample) => void;
  }) => {
    if (m.assignRefetch) p.refetchRef.current = m.refetchSpy;
    return (
      <div data-testid="env-table">
        {p.toolbarActions}
        <button type="button" onClick={() => p.onEdit(sample)}>tbl-edit</button>
        <button type="button" onClick={() => p.onDelete(sample)}>tbl-delete</button>
        <button type="button" onClick={() => p.onSetDefault(sample)}>tbl-default</button>
        <button type="button" onClick={() => p.onTest(sample)}>tbl-test</button>
      </div>
    );
  },
}));

vi.mock('../../src/pages/environment/env-entry', async (io) => {
  const actual = await io<typeof import('../../src/pages/environment/env-entry')>();
  return {
    ...actual,
    EnvEntryForm: (p: {
      open: boolean;
      onClose: () => void;
      onSubmit: (v: EnvEntryFormValues) => void;
      onTest: (e: typeof sample) => void;
    }) =>
      p.open ? (
        <div data-testid="env-form">
          <button
            type="button"
            onClick={() => p.onSubmit({ name: 'New Name', description: 'desc', is_default: false, is_active: true, config: { host: 'h' } })}
          >
            form-submit
          </button>
          <button type="button" onClick={p.onClose}>form-close</button>
          <button type="button" onClick={() => p.onTest(sample)}>form-test</button>
        </div>
      ) : null,
  };
});

vi.mock('../../src/pages/environment/test-panels', () => ({
  default: (p: { entry: typeof sample | null; onClose: () => void }) =>
    p.entry ? (
      <div data-testid="test-drawer">
        <span>testing:{p.entry.name}</span>
        <button type="button" onClick={p.onClose}>drawer-close</button>
      </div>
    ) : null,
}));

// PortalMappingTab children
vi.mock('../../src/pages/environment/portal-mapping/PortalMappingTable', () => ({
  default: (p: {
    fetchRows: (q: unknown) => Promise<{ rows: unknown[]; total: number }>;
    refetchRef: { current: (() => void) | null };
    onInfo: (r: unknown) => void;
    onAssign: (p: unknown) => void;
  }) => {
    if (m.assignRefetch) p.refetchRef.current = m.refetchSpy;
    return (
      <div data-testid="mapping-table">
        <button type="button" onClick={async () => { (globalThis as { __rows?: unknown }).__rows = await p.fetchRows({ page: 0 }); }}>
          map-fetch
        </button>
        <button type="button" onClick={() => p.onInfo({ portal: { key: 'crm', name: 'CRM' }, entries: [] })}>map-info</button>
        <button type="button" onClick={() => p.onAssign({ key: 'crm', name: 'CRM' })}>map-assign</button>
      </div>
    );
  },
}));
vi.mock('../../src/pages/environment/portal-mapping/PortalInfoDialog', () => ({
  default: (p: { row: unknown; onClose: () => void }) =>
    p.row ? <button type="button" onClick={p.onClose}>info-close</button> : null,
}));
vi.mock('../../src/pages/environment/PortalEnvDrawer', () => ({
  default: (p: { portal: unknown; onClose: () => void; onSaved: () => void }) =>
    p.portal ? (
      <div>
        <button type="button" onClick={p.onSaved}>drawer-saved</button>
        <button type="button" onClick={p.onClose}>penv-close</button>
      </div>
    ) : null,
}));

import EnvironmentPage from '../../src/pages/environment/index';
import EnvVariablesTab from '../../src/pages/environment/EnvVariablesTab';
import PortalMappingTab from '../../src/pages/environment/PortalMappingTab';

const catDef = makeEnvCategoryDef({ category: 'EMAIL', label: 'Email', fields: [{ name: 'host', label: 'Host', secret: false, number: false, bool: false }] });
const twilioDef = makeEnvCategoryDef({ category: 'TWILIO', label: 'Twilio' });
// The tabs/fields are driven entirely by the server's envCategories query.
const serverCategories = { envCategories: [catDef, twilioDef] };

beforeEach(() => {
  notify.mockReset();
  confirmMock.mockReset();
  refetchSpy.mockReset();
  a.run.mockReset();
  a.run.mockResolvedValue({ data: {} });
  a.queryData = serverCategories;
  a.mutLoading = false;
  a.clientQuery.mockReset();
  a.refetchQueries.mockReset();
  a.refetchQueries.mockResolvedValue([]);
  st.assignRefetch = true;
});

describe('EnvironmentPage (sidebar)', () => {
  it('opens on the overview, then shows a category and Portal Mapping from the sidebar', () => {
    render(<EnvironmentPage />);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByTestId('env-overview')).toBeInTheDocument();
    expect(screen.getByTestId('env-secret-warning')).toBeInTheDocument();
    expect(screen.queryByTestId('env-table')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('env-section-EMAIL'));
    expect(screen.getByTestId('env-table')).toBeInTheDocument();
    expect(screen.queryByTestId('env-overview')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('env-section-mapping'));
    expect(screen.getByTestId('mapping-table')).toBeInTheDocument();
    expect(screen.queryByTestId('env-table')).not.toBeInTheDocument();
  });

  it('puts the environment switch after the title, as the shared header’s action', () => {
    render(<EnvironmentPage />);
    const header = screen.getByTestId('page-header');

    expect(header.firstElementChild).toContainElement(screen.getByRole('heading', { level: 1 }));
    expect(header.lastElementChild).toContainElement(screen.getByTestId('environment-switch'));
  });

  it('narrows the sidebar to the categories the search matches', () => {
    render(<EnvironmentPage />);
    fireEvent.change(screen.getByTestId('env-sidebar-search'), { target: { value: 'twil' } });
    expect(screen.getByTestId('env-section-TWILIO')).toBeInTheDocument();
    expect(screen.queryByTestId('env-section-EMAIL')).not.toBeInTheDocument();
  });
});

describe('EnvVariablesTab', () => {
  it('shows progress until the server sends its category catalogue', () => {
    a.queryData = undefined;
    const { container } = render(<EnvVariablesTab />);
    expect(container.querySelector('.MuiLinearProgress-root')).toBeInTheDocument();
    expect(screen.queryByTestId('env-table')).not.toBeInTheDocument();
  });

  it('renders a tab per server category, including ones the portal never listed', () => {
    a.queryData = { envCategories: [catDef, makeEnvCategoryDef({ category: 'SLACK', label: 'Slack' })] };
    render(<EnvVariablesTab />);
    expect(screen.getByRole('tab', { name: 'Slack' })).toBeInTheDocument();
  });

  it('creates an entry and refetches', async () => {
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: /Add Email/i }));
    fireEvent.click(screen.getByRole('button', { name: 'form-submit' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('New Name created', 'success'));
    expect(refetchSpy).toHaveBeenCalled();
  });

  it('updates an entry using the server category definition and busy flag', async () => {
    a.queryData = { envCategories: [catDef] };
    a.mutLoading = true; // exercises the busy OR expression truthy side
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'form-submit' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('New Name updated', 'success'));
  });

  it('notifies on a submit error', async () => {
    a.run.mockRejectedValue(new Error('create boom'));
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: /Add Email/i }));
    fireEvent.click(screen.getByRole('button', { name: 'form-submit' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('create boom', 'error'));
  });

  it('deletes after confirm and refetches', async () => {
    confirmMock.mockResolvedValue(true);
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-delete' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('SMTP One deleted', 'success'));
  });

  it('skips delete when the confirm is declined', async () => {
    confirmMock.mockResolvedValue(false);
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-delete' }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(notify).not.toHaveBeenCalled();
  });

  it('notifies on a delete error', async () => {
    confirmMock.mockResolvedValue(true);
    a.run.mockRejectedValue(new Error('del boom'));
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-delete' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('del boom', 'error'));
  });

  it('sets a default (null refetchRef branch) and notifies', async () => {
    st.assignRefetch = false; // refetchRef.current stays null -> optional-chain short circuit
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-default' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('SMTP One is now the default', 'success'));
  });

  it('sets a default (assigned refetchRef branch) and notifies', async () => {
    render(<EnvVariablesTab />); // assignRefetch stays true -> refetchRef.current invoked
    fireEvent.click(screen.getByRole('button', { name: 'tbl-default' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('SMTP One is now the default', 'success'));
    expect(refetchSpy).toHaveBeenCalled();
  });

  it('notifies on a set-default error', async () => {
    a.run.mockRejectedValue(new Error('def boom'));
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-default' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('def boom', 'error'));
  });

  it('switches the active category tab', () => {
    render(<EnvVariablesTab />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBeGreaterThan(1);
    fireEvent.click(tabs[1]); // exercises the Tabs onChange -> setCategory
    expect(screen.getByTestId('env-table')).toBeInTheDocument();
  });

  it('opens the test drawer from the table and from the form, then closes it', () => {
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-test' }));
    expect(screen.getByText('testing:SMTP One')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'drawer-close' }));
    expect(screen.queryByTestId('test-drawer')).not.toBeInTheDocument();
    // form-test path: opens form via edit, then jumps to the test drawer
    fireEvent.click(screen.getByRole('button', { name: 'tbl-edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'form-test' }));
    expect(screen.getByText('testing:SMTP One')).toBeInTheDocument();
  });

  it('closes the form via its close button', () => {
    render(<EnvVariablesTab />);
    fireEvent.click(screen.getByRole('button', { name: 'tbl-edit' }));
    expect(screen.getByTestId('env-form')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'form-close' }));
    expect(screen.queryByTestId('env-form')).not.toBeInTheDocument();
  });
});

describe('PortalMappingTab', () => {
  it('joins portals with their assigned entries and refetches on save', async () => {
    a.clientQuery
      .mockResolvedValueOnce({ data: { portalModesTable: { rows: [{ key: 'crm', name: 'CRM' }], total: 1 } } })
      .mockResolvedValueOnce({ data: { envEntries: [{ ...sample, assigned_portals: ['crm'] }, { ...sample, id: 'x2', assigned_portals: ['ads'] }] } });
    render(<PortalMappingTab />);
    fireEvent.click(screen.getByRole('button', { name: 'map-fetch' }));
    await waitFor(() => {
      const res = (globalThis as { __rows?: { rows: { entries: unknown[] }[]; total: number } }).__rows;
      expect(res?.total).toBe(1);
      expect(res?.rows[0].entries).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'map-info' }));
    fireEvent.click(screen.getByRole('button', { name: 'info-close' }));

    fireEvent.click(screen.getByRole('button', { name: 'map-assign' }));
    fireEvent.click(screen.getByRole('button', { name: 'drawer-saved' })); // handleSaved -> refetch
    expect(refetchSpy).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'penv-close' }));
  });
});
