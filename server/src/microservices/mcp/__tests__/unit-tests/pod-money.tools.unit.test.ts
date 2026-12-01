import { resolvers, typeDefsByModule } from '@modules/index';
import { print, validate, type DocumentNode } from 'graphql';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { MCP_ENDPOINTS } from '../../catalog/endpoints';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { WATERFALL_FIELDS, type PodMoneySplit, type PodWaterfall } from '../../tools/pods/pod-money.split';
import {
  HOW_TO_READ,
  POD_MONEY_RULE,
  POD_MONEY_TOOLS,
  podMoneySplitTool,
  potentialMoneySplitTool,
  riskMoneySplitTool,
  settlementMoneySplitTool,
} from '../../tools/pods/pod-money.tools';
import type { CuratedTool } from '../../tools/tool.types';
import { toolContext, type FakeContext } from './fixtures';

const ZERO = Object.fromEntries(WATERFALL_FIELDS.map((field) => [field, 0])) as PodWaterfall;
const PAID: PodWaterfall = {
  ...ZERO,
  amount: 1000,
  gst_pct: 18,
  gst_amount: 152.54,
  net_amount: 847.46,
  platform_fee_pct: 5,
  platform_fee_amount: 42.37,
  pool_amount: 805.09,
  venue_amount: 300,
  venue_commission_pct: 10,
  venue_commission_amount: 30,
  venue_receives: 270,
  host_amount: 505.09,
  host_commission_pct: 10,
  host_commission_amount: 50.51,
  host_receives: 454.58,
};

interface Answer {
  money_split: PodMoneySplit | null;
  no_split_reason?: string;
  how_to_read?: string;
  pod?: Record<string, unknown>;
  projection?: Record<string, unknown>;
  settlement?: Record<string, unknown>;
  risk?: Record<string, unknown>;
  at_fewest_guests?: { total_spots: number; payable_spots: number; money_split: PodMoneySplit | null } | null;
}

let context: FakeContext;
const run = async (tool: CuratedTool, args: Record<string, unknown>) => (await tool.run(context, args)) as Answer;
const answer = (field: string, value: unknown) => ({ data: { [field]: value } });
const documentOf = (call: number) => context.execute.mock.calls[call][0] as DocumentNode;
const variablesOf = (call: number) => context.execute.mock.calls[call][1] as Record<string, unknown>;
const amounts = (split: PodMoneySplit | null | undefined) => split?.rows.map((row) => [row.key, row.amount]);

const FIVE_ROWS = [
  ['host', 454.58],
  ['venue', 270],
  ['club', 0],
  ['duncit', 122.88],
  ['govt', 152.54],
];
const BREAKDOWN = { pod_id: 'p1', pod_title: 'Sunday Pottery', settlement_status: 'NOT_COMPLETED', frozen: false, is_free: false, currency_symbol: '₹', waterfall: PAID };

beforeEach(() => {
  context = toolContext();
});

describe('the four pod money tools', () => {
  it('are read-only, filed under Pods, and never ask for a yes', () => {
    expect(POD_MONEY_TOOLS.map((tool) => [tool.name, tool.category, tool.risk, tool.confirm, tool.outward])).toEqual([
      ['pods_money_split', 'pods', 'READ', false, false],
      ['pods_potential_money_split', 'pods', 'READ', false, false],
      ['pods_settlement_money_split', 'pods', 'READ', false, false],
      ['pods_risk_money_split', 'pods', 'READ', false, false],
    ]);
  });

  it('are listed where their screens are', () => {
    expect(podMoneySplitTool.listedOn).toEqual([GATEWAY_ENDPOINT, 'finance', 'pods', 'admin', 'regional-club-admin', 'app', 'partners']);
    expect(potentialMoneySplitTool.listedOn).toEqual([GATEWAY_ENDPOINT, 'app', 'partners']);
    expect(settlementMoneySplitTool.listedOn).toEqual([GATEWAY_ENDPOINT, 'pods', 'admin', 'regional-club-admin', 'app', 'partners']);
    expect(riskMoneySplitTool.listedOn).toEqual([GATEWAY_ENDPOINT, 'pods', 'admin', 'regional-club-admin']);
  });

  it('name Duncit’s row and the GST row apart in what the AI is told', () => {
    for (const tool of POD_MONEY_TOOLS) {
      expect(tool.description).toContain('Duncit Commission & Fees');
      expect(tool.description).toContain('Govt Charges (GST)');
      expect(tool.description.startsWith('[Pods · Read-only]')).toBe(true);
    }
  });

  it('run operations the real API accepts', async () => {
    registerCatalogSource({ typeDefsByModule, resolvers });
    const { schema } = getCatalog();
    context.execute.mockResolvedValue({
      data: {
        podFinanceBreakdown: BREAKDOWN,
        potentialPodEarnings: { waterfall: PAID, minimum: null },
        publicFinanceSettings: { currency_symbol: '₹' },
        podSettlementPreview: { currency_symbol: '₹', waterfall: PAID },
        podCancellationRisk: { currency_symbol: '₹', waterfall: PAID },
      },
    });
    await run(podMoneySplitTool, { pod_id: 'p1' });
    await run(potentialMoneySplitTool, { pod_amount: 1000, no_of_spots: 30 });
    await run(settlementMoneySplitTool, { pod_id: 'p1', venue_bill_amount: 0 });
    await run(riskMoneySplitTool, { pod_id: 'p1' });
    expect(context.execute).toHaveBeenCalledTimes(5);
    for (const [document] of context.execute.mock.calls) {
      expect(validate(schema, document as DocumentNode).map((error) => error.message)).toEqual([]);
      expect(print(document as DocumentNode)).not.toContain('mutation');
    }
  });

  it.each(POD_MONEY_TOOLS.map((tool) => [tool.name, tool] as const))('%s passes on the API’s own refusal, code and all', async (_name, tool) => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Not yours', extensions: { code: 'FORBIDDEN' } }] });
    const args = tool === potentialMoneySplitTool ? { pod_amount: 1, no_of_spots: 2 } : { pod_id: 'p1', ...(tool === settlementMoneySplitTool && { venue_bill_amount: 0 }) };
    await expect(run(tool, args)).rejects.toMatchObject({ message: 'Not yours', extensions: { code: 'FORBIDDEN' } });
  });

  it.each(POD_MONEY_TOOLS.map((tool) => [tool.name, tool] as const))('%s refuses missing or unknown arguments before any call', async (_name, tool) => {
    await expect(run(tool, {})).rejects.toBeInstanceOf(ToolInputError);
    await expect(run(tool, { pod_id: 'p1', pod_amount: 1, no_of_spots: 2, venue_bill_amount: 0, drop: true })).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('pods_money_split', () => {
  it('reads podFinanceBreakdown of that pod and nothing else', async () => {
    context.execute.mockResolvedValue(answer('podFinanceBreakdown', BREAKDOWN));
    await run(podMoneySplitTool, { pod_id: 'p1' });
    expect(context.execute).toHaveBeenCalledTimes(1);
    expect(variablesOf(0)).toEqual({ pod_id: 'p1' });
  });

  it('answers the five rows, the pod’s facts and how to read them, not the raw waterfall', async () => {
    context.execute.mockResolvedValue(answer('podFinanceBreakdown', BREAKDOWN));
    const result = await run(podMoneySplitTool, { pod_id: 'p1' });
    expect(amounts(result.money_split)).toEqual(FIVE_ROWS);
    expect(result.money_split?.reconciled).toBe(true);
    expect(result.how_to_read).toBe(HOW_TO_READ);
    expect(result.pod).toMatchObject({ pod_id: 'p1', pod_title: 'Sunday Pottery', frozen: false, currency_symbol: '₹' });
    expect(result.pod).not.toHaveProperty('waterfall');
  });

  it('titles the host’s row for someone reading another person’s pod', async () => {
    context.execute.mockResolvedValue(answer('podFinanceBreakdown', BREAKDOWN));
    expect((await run(podMoneySplitTool, { pod_id: 'p1' })).money_split?.rows[0].title).toBe('Host Earning');
  });

  it('gives a reason instead of five zeros for a free pod', async () => {
    context.execute.mockResolvedValue(answer('podFinanceBreakdown', { ...BREAKDOWN, is_free: true, waterfall: ZERO }));
    const result = await run(podMoneySplitTool, { pod_id: 'p1' });
    expect(result).toMatchObject({ money_split: null, no_split_reason: 'A free pod collects nothing, so there is no split.' });
    expect(result).not.toHaveProperty('how_to_read');
  });

  it('gives a reason for a paid pod nobody has booked', async () => {
    context.execute.mockResolvedValue(answer('podFinanceBreakdown', { ...BREAKDOWN, waterfall: ZERO }));
    expect((await run(podMoneySplitTool, { pod_id: 'p1' })).no_split_reason).toContain('Nothing has been collected');
  });
});

describe('pods_potential_money_split', () => {
  const PROJECTION = { total_spots: 30, payable_spots: 29, is_free: false, viable: true, waterfall: PAID, minimum: null };
  const project = (over: Record<string, unknown> = {}) =>
    context.execute
      .mockResolvedValueOnce(answer('potentialPodEarnings', { ...PROJECTION, ...over }))
      .mockResolvedValueOnce(answer('publicFinanceSettings', { currency_symbol: '₹' }));

  it('sends only the inputs the person gave', async () => {
    project();
    await run(potentialMoneySplitTool, { pod_amount: 1000, no_of_spots: 30, venue_id: 'v1', venue_amount: 300 });
    expect(variablesOf(0)).toEqual({ pod_amount: 1000, no_of_spots: 30, venue_id: 'v1', venue_amount: 300 });
  });

  it('answers the host’s own rows in the platform’s currency', async () => {
    project();
    const result = await run(potentialMoneySplitTool, { pod_amount: 1000, no_of_spots: 30 });
    expect(result.money_split?.rows[0].title).toBe('Your Earning (Host)');
    expect(amounts(result.money_split)).toEqual(FIVE_ROWS);
    expect(result.projection).toMatchObject({ total_spots: 30, payable_spots: 29, viable: true, currency_symbol: '₹' });
    expect(result.projection).not.toHaveProperty('waterfall');
    expect(result.at_fewest_guests).toBeNull();
  });

  it('adds the rows at the fewest guests when a minimum was asked for', async () => {
    project({ minimum: { total_spots: 10, payable_spots: 9, waterfall: { ...PAID, amount: 500, gst_amount: 76.27 } } });
    const result = await run(potentialMoneySplitTool, { pod_amount: 1000, no_of_spots: 30, min_spots: 10, venue_amount_at_min: 300 });
    expect(variablesOf(0)).toMatchObject({ min_spots: 10, venue_amount_at_min: 300 });
    expect(result.at_fewest_guests).toMatchObject({ total_spots: 10, payable_spots: 9 });
    expect(result.at_fewest_guests?.money_split?.rows[4]).toMatchObject({ key: 'govt', amount: 76.27 });
  });

  it('has no rows at the fewest guests either when nothing is collected there', async () => {
    project({ minimum: { total_spots: 1, payable_spots: 0, waterfall: ZERO } });
    expect((await run(potentialMoneySplitTool, { pod_amount: 1000, no_of_spots: 30, min_spots: 1 })).at_fewest_guests).toEqual({
      total_spots: 1,
      payable_spots: 0,
      money_split: null,
    });
  });

  it('says a free pod has no split', async () => {
    project({ is_free: true, waterfall: ZERO });
    expect((await run(potentialMoneySplitTool, { pod_amount: 0, no_of_spots: 30, pod_type: 'FREE' })).no_split_reason).toContain('A free pod');
  });

  it('says inputs that collect nothing have no split', async () => {
    project({ waterfall: ZERO });
    expect((await run(potentialMoneySplitTool, { pod_amount: 0, no_of_spots: 30 })).no_split_reason).toContain('These inputs collect nothing');
  });

  it.each([
    ['a negative price', { pod_amount: -1, no_of_spots: 30 }],
    ['no spots', { pod_amount: 100, no_of_spots: 0 }],
    ['half a spot', { pod_amount: 100, no_of_spots: 1.5 }],
    ['an unknown pod type', { pod_amount: 100, no_of_spots: 3, pod_type: 'CHEAP' }],
    ['an unknown offer model', { pod_amount: 100, no_of_spots: 3, venue_offer_model: 'PER_DAY' }],
    ['more than 720 hours', { pod_amount: 100, no_of_spots: 3, venue_hours: 721 }],
  ])('refuses %s without calling the API', async (_name, args) => {
    await expect(run(potentialMoneySplitTool, args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('pods_settlement_money_split', () => {
  const SETTLEMENT = { pod_id: 'p1', pod_title: 'Sunday Pottery', currency_symbol: '₹', attended_seats: 1, booked_seats: 2, waterfall: PAID };

  it('previews the split for the bill given', async () => {
    context.execute.mockResolvedValue(answer('podSettlementPreview', SETTLEMENT));
    const result = await run(settlementMoneySplitTool, { pod_id: 'p1', venue_bill_amount: 450, include_slot_price: false, overtime_hours: 1.5 });
    expect(variablesOf(0)).toEqual({ pod_id: 'p1', venue_bill_amount: 450, include_slot_price: false, overtime_hours: 1.5 });
    expect(amounts(result.money_split)).toEqual(FIVE_ROWS);
    expect(result.settlement).toMatchObject({ attended_seats: 1, booked_seats: 2 });
    expect(result.settlement).not.toHaveProperty('waterfall');
  });

  it('never selects the guest roster', async () => {
    context.execute.mockResolvedValue(answer('podSettlementPreview', SETTLEMENT));
    await run(settlementMoneySplitTool, { pod_id: 'p1', venue_bill_amount: 0 });
    expect(print(documentOf(0))).not.toMatch(/attendees|phone|email/);
  });

  it('says there is no split when no attended booking paid anything', async () => {
    context.execute.mockResolvedValue(answer('podSettlementPreview', { ...SETTLEMENT, waterfall: ZERO }));
    expect((await run(settlementMoneySplitTool, { pod_id: 'p1', venue_bill_amount: 0 })).no_split_reason).toContain('No attended booking');
  });

  it.each([
    ['no bill', { pod_id: 'p1' }],
    ['a negative bill', { pod_id: 'p1', venue_bill_amount: -5 }],
    ['a bill written as text', { pod_id: 'p1', venue_bill_amount: '500' }],
    ['a fraction of a person', { pod_id: 'p1', venue_bill_amount: 0, venue_pax: 2.5 }],
    ['a negative overtime', { pod_id: 'p1', venue_bill_amount: 0, overtime_hours: -1 }],
    ['an empty pod id', { pod_id: '', venue_bill_amount: 0 }],
  ])('refuses %s without calling the API', async (_name, args) => {
    await expect(run(settlementMoneySplitTool, args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('pods_risk_money_split', () => {
  const RISK = { pod_id: 'p1', state: 'AT_RISK', at_risk: true, currency_symbol: '₹', shortfall: 1194.91, cancel_at: '2026-12-02T10:00:00.000Z' };
  const LOSS = { ...PAID, venue_amount: 2000, venue_commission_amount: 200, venue_receives: 1800, host_amount: -1194.91, host_commission_amount: 0, host_receives: -1194.91 };

  it('shows the host’s loss that puts the pod at risk', async () => {
    context.execute.mockResolvedValue(answer('podCancellationRisk', { ...RISK, waterfall: LOSS }));
    const result = await run(riskMoneySplitTool, { pod_id: 'p1' });
    expect(variablesOf(0)).toEqual({ pod_id: 'p1' });
    expect(result.money_split?.rows[0]).toMatchObject({ key: 'host', amount: -1194.91 });
    expect(result.money_split?.reconciled).toBe(true);
    expect(result.risk).toMatchObject({ state: 'AT_RISK', shortfall: 1194.91, cancel_at: '2026-12-02T10:00:00.000Z' });
    expect(result.risk).not.toHaveProperty('waterfall');
  });

  it('still shows the rows when nothing is collected but a venue is owed', async () => {
    context.execute.mockResolvedValue(answer('podCancellationRisk', { ...RISK, waterfall: { ...ZERO, venue_amount: 500, venue_receives: 450, venue_commission_amount: 50, host_receives: -500 } }));
    expect((await run(riskMoneySplitTool, { pod_id: 'p1' })).money_split?.rows[0].amount).toBe(-500);
  });

  it('gives a reason for a pod no calculation was run on', async () => {
    context.execute.mockResolvedValue(answer('podCancellationRisk', { ...RISK, state: 'CLOSED', waterfall: ZERO }));
    expect(await run(riskMoneySplitTool, { pod_id: 'p1' })).toMatchObject({ money_split: null, no_split_reason: expect.stringContaining('no state that runs the calculation') });
  });
});

describe('POD_MONEY_RULE', () => {
  it('is told on every connector that lists pods_money_split, and on no other', () => {
    const told = [GATEWAY_ENDPOINT, ...MCP_ENDPOINTS.map((endpoint) => endpoint.key)].filter((key) => instructionsFor(key).includes(POD_MONEY_RULE));
    expect(told.toSorted((a, b) => a.localeCompare(b))).toEqual([...podMoneySplitTool.listedOn].sort((a, b) => a.localeCompare(b)));
  });

  it('keeps GST away from Duncit and warns about duncit_revenue', () => {
    expect(POD_MONEY_RULE).toContain('never call it Duncit’s');
    expect(POD_MONEY_RULE).toContain('duncit_revenue also holds the club admin cut');
  });
});
