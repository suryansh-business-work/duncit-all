import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { useHostEditor } from '../../../src/hosts/editor/useHostEditor';
import { hostToValues } from '../../../src/hosts/editor/mappers';
import {
  ADMIN_CREATE_HOST,
  ADMIN_UPDATE_HOST,
  HOST_DETAIL,
  SET_HOST_ACTIVE,
  SET_HOST_DEDUCTIONS,
  SET_HOST_PRICING_INCLUSION,
  SET_HOST_VENUE_REQUEST_LIMIT,
  SET_HOST_POD_MIN_ADVANCE_DAYS,
} from '../../../src/hosts/queries';
import { blankHostValues } from '../../../src/hosts/editor/types';
import { hostRecord } from '../../fixtures';
import { BOTH_INCLUDED, pricingDefaultsMock } from '../../pricing-defaults';
import { hostDetailMock, hostPayload } from '../../../src/hosts/__tests__/host-response';

const session = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] as string[] }));
const calls = vi.hoisted(() => ({ log: [] as { op: string; variables: Record<string, unknown> }[] }));

vi.mock('@duncit/user-context', () => ({
  useUserData: () => ({ user: { roles: session.roles } }),
}));

const HOST_ID = hostRecord.id;

const write = (
  op: string,
  query: MockedResponse['request']['query'],
  data: Record<string, unknown>,
  options: { error?: Error; times?: number } = {},
): MockedResponse => ({
  request: {
    query,
    variables: (variables: Record<string, unknown>) => {
      calls.log.push({ op, variables });
      return true;
    },
  },
  maxUsageCount: options.times ?? 1,
  ...(options.error ? { error: options.error } : { result: { data } }),
});

const host = (id = HOST_ID) => ({ __typename: 'Host', id, status: 'APPROVED' });

const governanceMocks = () => [
  write('update', ADMIN_UPDATE_HOST, { adminUpdateHost: host() }),
  write('deductions', SET_HOST_DEDUCTIONS, { setHostDeductions: true }),
  write('active', SET_HOST_ACTIVE, { setHostActive: { __typename: 'Host', id: HOST_ID, is_active: false } }),
  write('limit', SET_HOST_VENUE_REQUEST_LIMIT, {
    setHostVenueRequestLimit: { __typename: 'Host', id: HOST_ID, venue_requests_limit_override: 4 },
  }),
  write('minAdvance', SET_HOST_POD_MIN_ADVANCE_DAYS, {
    setHostPodMinAdvanceDays: { __typename: 'Host', id: HOST_ID, pod_min_advance_days_override: 5 },
  }),
  write('pricing', SET_HOST_PRICING_INCLUSION, {
    setHostPricingInclusion: { __typename: 'VenuePricingInclusion', venue_gst_inclusive: null, venue_commission_inclusive: false },
  }),
];

const ops = () => calls.log.map((entry) => entry.op);

function mount(entry: string, hostId: string, mocks: MockedResponse[]) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[pricingDefaultsMock(), ...mocks]}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="*" element={children} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>
  );
  return renderHook(() => ({ editor: useHostEditor(hostId), location: useLocation() }), { wrapper });
}

const loadedEdit = async (mocks: MockedResponse[]) => {
  const view = mount(`/hosts/${HOST_ID}/edit`, HOST_ID, [
    hostDetailMock(HOST_ID, hostPayload()),
    ...mocks,
  ]);
  await waitFor(() => expect(view.result.current.editor.host).not.toBeNull());
  return view;
};

beforeEach(() => {
  calls.log.length = 0;
  session.roles = ['SUPER_ADMIN'];
});

describe('useHostEditor / loading', () => {
  it('starts blank while appointing a host, once the pricing defaults are in', async () => {
    const { result } = mount('/hosts/new', '', []);
    // The form waits for Finance's pricing defaults, so their arrival never resets an edit.
    expect(result.current.editor.loading).toBe(true);
    await waitFor(() => expect(result.current.editor.loading).toBe(false));
    const { editor } = result.current;

    expect(editor.isEdit).toBe(false);
    expect(editor.host).toBeNull();
    expect(editor.form.getValues('full_name')).toBe('');
    // A new host follows the venue's setting for both switches.
    expect(editor.form.getValues('pricing_inclusion.venue_gst_inclusive.follow')).toBe(true);
    expect(editor.form.getValues('pricing_inclusion.venue_commission_inclusive.follow')).toBe(true);
  });

  it('hydrates the form from the stored host', async () => {
    const { result } = await loadedEdit([]);
    expect(result.current.editor.isEdit).toBe(true);
    await waitFor(() =>
      expect(result.current.editor.form.getValues('full_name')).toBe(hostRecord.full_name),
    );
  });

  it('reports a failed read as the query error', async () => {
    const view = mount(`/hosts/${HOST_ID}/edit`, HOST_ID, [
      {
        request: { query: HOST_DETAIL, variables: { host_doc_id: HOST_ID } },
        result: { errors: [new GraphQLError('Forbidden')] },
      },
    ]);
    await waitFor(() => expect(view.result.current.editor.error?.message).toBe('Forbidden'));
  });
});

describe('useHostEditor / saving an existing host', () => {
  it.each([
    ['0', 0],
    ['', null],
  ])('sends a commission field of "%s" as %s', async (typed, sent) => {
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({ ...hostToValues(hostPayload()), host_commission_pct: typed });
    });

    expect(calls.log.find((entry) => entry.op === 'deductions')?.variables).toEqual({
      user_id: hostRecord.user_id,
      host_commission_pct: sent,
      exact: true,
    });
  });

  it.each([
    ['18', 18],
    ['0', 0],
  ])('sends only the own-venue commission "%s" when only it moved', async (typed, sent) => {
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({ ...hostToValues(hostPayload()), own_venue_commission_pct: typed });
    });

    expect(calls.log.find((entry) => entry.op === 'deductions')?.variables).toEqual({
      user_id: hostRecord.user_id,
      own_venue_commission_pct: sent,
    });
  });

  it('writes the record, the commission, the live switch and the request limit', async () => {
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload()),
        status: 'REJECTED',
        is_active: false,
        host_commission_pct: '14',
        venue_requests_limit_override: '4',
      });
    });

    expect(ops()).toEqual(['update', 'deductions', 'active', 'limit']);
    const byOp = Object.fromEntries(calls.log.map((entry) => [entry.op, entry.variables]));
    expect(byOp.update).toMatchObject({ host_doc_id: HOST_ID, status: 'REJECTED' });
    // Only a complete Super → Category → Sub row is sent; the abandoned one is dropped.
    expect(byOp.update.categories).toEqual([
      {
        super_category_id: '66a0000000000000000000a1',
        category_id: '66a0000000000000000000b2',
        sub_category_id: '66a0000000000000000000c3',
      },
    ]);
    expect(byOp.deductions).toEqual({ user_id: hostRecord.user_id, host_commission_pct: 14, exact: true });
    expect(byOp.active).toEqual({ host_doc_id: HOST_ID, active: false });
    expect(byOp.limit).toEqual({ host_doc_id: HOST_ID, limit: 4 });
    expect(result.current.location.pathname).toBe(`/hosts/${HOST_ID}`);
    expect(result.current.editor.saveError).toBeNull();
  });

  it('sends no live switch or limit when neither moved', async () => {
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit(hostToValues(hostPayload()));
    });

    expect(ops()).toEqual(['update']);
  });

  it('clears an existing request limit with null', async () => {
    const { result } = mount(`/hosts/${HOST_ID}/edit`, HOST_ID, [
      hostDetailMock(HOST_ID, hostPayload({ venue_requests_limit_override: 6 })),
      ...governanceMocks(),
    ]);
    await waitFor(() => expect(result.current.editor.host).not.toBeNull());

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload({ venue_requests_limit_override: 6 })),
        venue_requests_limit_override: '',
      });
    });

    expect(ops()).toEqual(['update', 'limit']);
    expect(calls.log.at(-1)?.variables).toEqual({ host_doc_id: HOST_ID, limit: null });
  });

  it('writes the Minimum Advance Days override when it moved', async () => {
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({ ...hostToValues(hostPayload()), pod_min_advance_days_override: '5' });
    });

    expect(ops()).toEqual(['update', 'minAdvance']);
    expect(calls.log.at(-1)?.variables).toEqual({ host_doc_id: HOST_ID, days: 5 });
  });

  it('clears an existing Minimum Advance Days override with null', async () => {
    const { result } = mount(`/hosts/${HOST_ID}/edit`, HOST_ID, [
      hostDetailMock(HOST_ID, hostPayload({ pod_min_advance_days_override: 7 })),
      ...governanceMocks(),
    ]);
    await waitFor(() => expect(result.current.editor.host).not.toBeNull());

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload({ pod_min_advance_days_override: 7 })),
        pod_min_advance_days_override: '',
      });
    });

    expect(ops()).toEqual(['update', 'minAdvance']);
    expect(calls.log.at(-1)?.variables).toEqual({ host_doc_id: HOST_ID, days: null });
  });

  it('writes details only, with no status, for a viewer who may not govern', async () => {
    session.roles = ['ALL_HOSTS_ACCESS'];
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload()),
        status: 'REJECTED',
        is_active: false,
        host_commission_pct: 90,
      });
    });

    expect(result.current.editor.canGovern).toBe(false);
    expect(ops()).toEqual(['update']);
    expect(calls.log[0].variables.status).toBeUndefined();
  });

  it('stays on the page with the server message when the write fails', async () => {
    const { result } = await loadedEdit([
      write('update', ADMIN_UPDATE_HOST, {}, { error: new Error('Aadhaar already used') }),
    ]);

    await act(async () => {
      await result.current.editor.submit(hostToValues(hostPayload()));
    });

    expect(result.current.editor.saveError).toBe('Aadhaar already used');
    expect(result.current.location.pathname).toBe(`/hosts/${HOST_ID}/edit`);
    expect(result.current.editor.busy).toBe(false);
  });
});

describe('useHostEditor / saving the pricing switches', () => {
  it("writes the host's switches on their account, after the commission, only the ones that moved", async () => {
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload(), BOTH_INCLUDED),
        // Stored: GST inside the price, the commission following. GST goes back to following; the commission is set on top.
        pricing_inclusion: {
          venue_gst_inclusive: { follow: true, included: true },
          venue_commission_inclusive: { follow: false, included: false },
        },
      });
    });

    expect(ops()).toEqual(['update', 'pricing']);
    expect(calls.log.at(-1)?.variables).toEqual({
      user_id: hostRecord.user_id,
      input: { venue_gst_inclusive: null, venue_commission_inclusive: false },
    });
  });

  it('never sends the switches for a viewer who may not govern', async () => {
    session.roles = ['ALL_HOSTS_ACCESS'];
    const { result } = await loadedEdit(governanceMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload(), BOTH_INCLUDED),
        pricing_inclusion: {
          venue_gst_inclusive: { follow: false, included: false },
          venue_commission_inclusive: { follow: false, included: false },
        },
      });
    });

    expect(ops()).toEqual(['update']);
  });

  it('stays on the page with the server message when the switches are refused', async () => {
    const { result } = await loadedEdit([
      ...governanceMocks().filter((mock) => mock.request.query !== SET_HOST_PRICING_INCLUSION),
      write('pricing', SET_HOST_PRICING_INCLUSION, {}, { error: new Error('Host is outside your city') }),
    ]);

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload(), BOTH_INCLUDED),
        pricing_inclusion: {
          venue_gst_inclusive: { follow: false, included: false },
          venue_commission_inclusive: { follow: true, included: true },
        },
      });
    });

    expect(result.current.editor.saveError).toBe('Host is outside your city');
    expect(result.current.location.pathname).toBe(`/hosts/${HOST_ID}/edit`);
  });

  it("writes a switch staff set while appointing a host, on the new host's account", async () => {
    const { result } = mount('/hosts/new', '', [
      write('create', ADMIN_CREATE_HOST, { adminCreateHost: host('h-new') }),
      write('deductions', SET_HOST_DEDUCTIONS, { setHostDeductions: true }),
      write('pricing', SET_HOST_PRICING_INCLUSION, {
        setHostPricingInclusion: { __typename: 'VenuePricingInclusion', venue_gst_inclusive: true, venue_commission_inclusive: null },
      }),
    ]);

    await act(async () => {
      await result.current.editor.submit({ ...hostToValues(hostPayload()), id: '', status: 'DRAFT', categories: [] });
    });

    // The fixture sets GST inside the price and lets the commission follow: only GST is written.
    expect(ops()).toEqual(['create', 'deductions', 'pricing']);
    expect(calls.log.at(-1)?.variables).toEqual({ user_id: hostRecord.user_id, input: { venue_gst_inclusive: true } });
  });
});

describe('useHostEditor / appointing a host', () => {
  const create = (data: Record<string, unknown>) => write('create', ADMIN_CREATE_HOST, data);

  it('creates, then applies the categories the create call does not take, and opens the host', async () => {
    const { result } = mount('/hosts/new', '', [
      create({ adminCreateHost: host('h-new') }),
      write('update', ADMIN_UPDATE_HOST, { adminUpdateHost: host('h-new') }),
      write('deductions', SET_HOST_DEDUCTIONS, { setHostDeductions: true }),
    ]);

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload()),
        id: '',
        status: 'APPROVED',
        // Pricing switches untouched: a new host follows the venue's setting.
        pricing_inclusion: blankHostValues.pricing_inclusion,
      });
    });

    expect(ops()).toEqual(['create', 'update', 'deductions']);
    expect(calls.log[0].variables).toMatchObject({
      target_user_id: hostRecord.user_id,
      submit: true,
    });
    expect(calls.log[1].variables.host_doc_id).toBe('h-new');
    expect(result.current.location.pathname).toBe('/hosts/h-new');
  });

  it('skips the second write when there are no categories to apply, and keeps a draft a draft', async () => {
    const { result } = mount('/hosts/new', '', [
      create({ adminCreateHost: host('h-new') }),
      write('deductions', SET_HOST_DEDUCTIONS, { setHostDeductions: true }),
    ]);

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload()),
        id: '',
        status: 'DRAFT',
        categories: [],
        pricing_inclusion: blankHostValues.pricing_inclusion,
      });
    });

    expect(ops()).toEqual(['create', 'deductions']);
    expect(calls.log[0].variables.submit).toBe(false);
  });

  it('never submits for review on behalf of a viewer who may not govern', async () => {
    session.roles = ['ALL_HOSTS_ACCESS'];
    const { result } = mount('/hosts/new', '', [create({ adminCreateHost: host('h-new') })]);

    await act(async () => {
      await result.current.editor.submit({
        ...hostToValues(hostPayload()),
        id: '',
        status: 'APPROVED',
        categories: [],
      });
    });

    expect(calls.log[0].variables.submit).toBe(false);
    expect(ops()).toEqual(['create']);
  });

  it('stops and says so when the create call answers without an id', async () => {
    const { result } = mount('/hosts/new', '', [create({ adminCreateHost: null })]);

    await act(async () => {
      await result.current.editor.submit({ ...hostToValues(hostPayload()), id: '' });
    });

    expect(result.current.editor.saveError).toBe('The host was not saved — no id came back.');
    expect(ops()).toEqual(['create']);
  });
});
