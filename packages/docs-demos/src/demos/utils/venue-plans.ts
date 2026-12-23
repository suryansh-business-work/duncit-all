import {
  canFinishCounter,
  isFeatureComingSoon,
  partnerMcpVideos,
  planForFlag,
  planOwnFeatures,
  resolveVenuePlans,
  VENUE_PLAN_KEYS,
  venuePlanChoice,
  venuePlanRupees,
  VENUE_SMART_FLAGS,
  type VenuePlanKey,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface PlanCardsMock {
  /** The plan the venue is on, and the days it has left. */
  held: { plan: VenuePlanKey; days_left: number | null };
  /** The flags switched on in the Tech portal. */
  live: string[];
  /** What venuePlans answered: money in paise. */
  offers: { plan: VenuePlanKey; annual_price_paise: number; on_sale: boolean }[];
}

interface McpVideosMock {
  /** What each studio app's Learnings list answered: id and topic of each row. */
  answer: Partial<Record<'venue' | 'host' | 'club' | 'brand', { rows: { id: string; topic: string }[] } | null>>;
}

interface PlanLockMock {
  /** The flag of the tool being opened. */
  flag: string;
  /** The venue's plan as venuePlan returns it. */
  held: { status: 'FREE' | 'ACTIVE' | 'EXPIRED'; last_plan: VenuePlanKey | null };
}

export const venuePlansDemos: PackageDemo[] = [
  defineDemo<PlanCardsMock>({
    id: 'venue-plans-cards',
    title: 'venue-plans — the four yearly plans as a venue on Basic sees them',
    note: 'Smart has no row in the answer, so its launch price shows and it cannot be bought yet. Set held.days_left to 60 or less and Basic offers a renewal.',
    mock: {
      held: { plan: 'BASIC', days_left: 200 },
      live: ['venue_smart_tables', 'venue_smart_table_qr', 'venue_smart_phone_cameras'],
      offers: [
        { plan: 'BASIC', annual_price_paise: 499_900, on_sale: true },
        { plan: 'AI_SMART_PLUS', annual_price_paise: 1_999_900, on_sale: true },
      ],
    },
    compute: ({ held, live, offers }) =>
      Object.fromEntries(
        resolveVenuePlans(offers).map((offer) => [
          offer.plan,
          {
            price: venuePlanRupees(offer.annual_price_paise),
            button: venuePlanChoice(offer, held),
            adds: planOwnFeatures(offer.plan).length,
            comingSoon: planOwnFeatures(offer.plan).filter((feature) => isFeatureComingSoon(feature, live)).map((feature) => feature.key),
          },
        ])
      ),
  }),
  defineDemo<PlanLockMock>({
    id: 'venue-plans-lock',
    title: 'venue-plans — which plan a locked tool needs, and when its counter still opens',
    note: `The plans are ${VENUE_PLAN_KEYS.join(', ')}. Change last_plan to BASIC and the counter stays shut: that plan never had one.`,
    mock: { flag: VENUE_SMART_FLAGS.POS, held: { status: 'EXPIRED', last_plan: 'SMART' } },
    compute: ({ flag, held }) => ({
      needs: planForFlag(flag),
      finishOpenBills: canFinishCounter(
        held,
        Object.values(VENUE_SMART_FLAGS).filter((known) => known === flag)
      ),
    }),
  }),
  defineDemo<McpVideosMock>({
    id: 'venue-plans-mcp-videos',
    title: 'partner-mcp — the videos duncit.com/solutions/mcp and partners.duncit.com/mcp show',
    note: 'Only topic partners-mcp is kept, and a video listed under several studio apps shows once. The AI assistant (MCP) row is AI Smart Plus for venues, free for the other partners.',
    mock: {
      answer: {
        venue: { rows: [{ id: 'connect', topic: 'partners-mcp' }, { id: 'slots', topic: 'venue-slots' }] },
        host: { rows: [{ id: 'connect', topic: 'partners-mcp' }, { id: 'host-prompts', topic: 'partners-mcp' }] },
        club: null,
      },
    },
    compute: ({ answer }) => ({
      videos: partnerMcpVideos(answer).map((video) => video.id),
      venuePlan: planForFlag(VENUE_SMART_FLAGS.MCP),
    }),
  }),
];
