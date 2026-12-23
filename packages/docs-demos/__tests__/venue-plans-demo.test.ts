import { describe, expect, it } from 'vitest';
import utils from '../src/demos/utils';

/** The yearly venue plan demos the Tech portal's Package Documentation runs. */

const demo = (id: string) => {
  const found = utils.demos.find((d) => d.id === id);
  if (!found?.compute) throw new Error(`no computed demo ${id}`);
  return { mock: found.mock as Record<string, unknown>, compute: found.compute };
};

describe('venue plan demos', () => {
  it('cards give a venue on Basic its own plan, the launch price of the plan the answer left out, and one it can move up to', () => {
    const { mock, compute } = demo('venue-plans-cards');
    expect(compute(mock)).toEqual({
      FREE: { price: '₹0', button: 'INCLUDED', adds: 10, comingSoon: [] },
      BASIC: { price: '₹4,999', button: 'CURRENT', adds: 4, comingSoon: ['callStaff', 'staffTasks'] },
      SMART: {
        price: '₹9,999',
        button: 'COMING_SOON',
        adds: 13,
        comingSoon: ['pos', 'posWeb', 'posUpi', 'posCard', 'posDiscounts', 'posRefunds', 'posOffline', 'kitchenOrders', 'devices', 'reports'],
      },
      // Reviews & ratings and the AI assistant (MCP) are sold in AI Smart Plus too; none of it is on sale in this answer yet.
      AI_SMART_PLUS: {
        price: '₹19,999',
        button: 'UPGRADE',
        adds: 10,
        comingSoon: ['networkCameras', 'footfall', 'tableMonitoring', 'reviewQr', 'googleProfile', 'feedbackInsights', 'complaints', 'aiReplies', 'mcp'],
      },
    });
  });

  it('cards offer a renewal once the plan is in its last 60 days', () => {
    const { mock, compute } = demo('venue-plans-cards');
    const cards = compute({ ...mock, held: { plan: 'BASIC', days_left: 60 } }) as Record<string, { button: string }>;
    expect(cards.BASIC?.button).toBe('RENEW');
  });

  it('mcp videos keep only the connecting Learnings, each once, and sell the venue connector in AI Smart Plus', () => {
    const { mock, compute } = demo('venue-plans-mcp-videos');
    expect(compute(mock)).toEqual({ videos: ['connect', 'host-prompts'], venuePlan: 'AI_SMART_PLUS' });
    expect(compute({ answer: {} })).toEqual({ videos: [], venuePlan: 'AI_SMART_PLUS' });
  });

  it('lock names Smart for the counter and lets an ended Smart venue finish its bills, not one that only had Basic', () => {
    const { mock, compute } = demo('venue-plans-lock');
    expect(compute(mock)).toEqual({ needs: 'SMART', finishOpenBills: true });
    expect(compute({ ...mock, held: { status: 'EXPIRED', last_plan: 'BASIC' } })).toEqual({ needs: 'SMART', finishOpenBills: false });
    expect(compute({ ...mock, held: { status: 'ACTIVE', last_plan: 'SMART' } })).toEqual({ needs: 'SMART', finishOpenBills: false });
  });
});
