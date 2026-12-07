import {
  ONBOARDING_ACTION_LABEL_KEYS,
  exitsOf,
  paletteFor,
  renameExits,
  routeRemovalMap,
  savedGraphInputs,
  type FlowEdgeDto,
  type FlowNodeDto,
} from '@duncit/automation-builder';
import { defineDemo, defineDemos } from '../types';

/** The canvas arrows renameExits works on, without this package depending on React Flow itself. */
type CanvasEdge = Parameters<typeof renameExits>[0][number];

interface RouterMock {
  /** A keyword router's routes, each its comma-separated keywords, in the order they are checked. */
  routes: { keywords: string }[];
  /** The route the operator removes (0-based). */
  remove: number;
  /** The arrows leaving the router before the removal. */
  arrows: { id: string; handle: string; target: string }[];
}

interface PaletteMock {
  /** What `automationOptions(channel, provider)` answers in `node_kinds` for this bot. */
  node_kinds: string[];
}

interface OnboardingMock {
  /** The action an OpenWA bot's onboarding step runs (one of automationOptions.onboarding_actions). */
  action: string;
  /** The exits the server gave that action, saved on the step when it was picked. */
  exits: string[];
}

interface SaveMock {
  /** The bot as last saved — what Bot settings sends back unchanged with its own fields. */
  nodes: FlowNodeDto[];
  edges: FlowEdgeDto[];
}

export default defineDemos('automation-builder', [
  defineDemo<RouterMock>({
    id: 'router-exits',
    title: 'Removing a keyword route keeps every arrow on its keywords',
    note:
      'Remove route 0 ("price, cost") and the "menu" arrow moves from route:1 to route:0 with its keywords; the removed route’s arrow is dropped, and Anything else is untouched.',
    mock: {
      routes: [{ keywords: 'price, cost' }, { keywords: 'menu' }, { keywords: 'timings, hours' }],
      remove: 0,
      arrows: [
        { id: 'e1', handle: 'route:0', target: 'send-prices' },
        { id: 'e2', handle: 'route:1', target: 'send-menu' },
        { id: 'e3', handle: 'route:2', target: 'send-hours' },
        { id: 'e4', handle: 'other', target: 'handover' },
      ],
    },
    compute: ({ routes, remove, arrows }) => {
      const edges: CanvasEdge[] = arrows.map((arrow) => ({ id: arrow.id, source: 'router', sourceHandle: arrow.handle, target: arrow.target }));
      const map = routeRemovalMap(remove, routes.length);
      const after = routes.filter((_route, index) => index !== remove);
      return {
        exitsBefore: exitsOf('keyword_router', { routes }),
        renameMap: map,
        exitsAfter: exitsOf('keyword_router', { routes: after }),
        arrowsAfter: renameExits(edges, 'router', map).map((edge) => `${edge.sourceHandle} → ${edge.target}`),
        handoverExits: exitsOf('handover', {}),
      };
    },
  }),
  defineDemo<PaletteMock>({
    id: 'palette',
    title: 'The palette is whatever the server says this bot can run',
    note: 'An OpenWA bot gets plain messages and media; an AiSensy bot gets template sends. Kinds the builder does not know are left out.',
    mock: {
      node_kinds: ['send_text', 'send_media', 'keyword_router', 'wait_for_reply', 'condition', 'handover', 'ai_compose', 'onboarding_action', 'not_a_kind'],
    },
    compute: ({ node_kinds }) => ({
      palette: paletteFor(node_kinds),
    }),
  }),
  defineDemo<OnboardingMock>({
    id: 'onboarding-step',
    title: 'An onboarding step’s exits are its action’s',
    note: 'OpenWA bots only. Picking an action saves the exits the server gives it (onboarding_actions), e.g. book → ok / failed; edit them and the step offers those; no action yet means a single Next.',
    mock: { action: 'book', exits: ['ok', 'failed'] },
    compute: ({ action, exits }) => ({
      exits: exitsOf('onboarding_action', { action, exits }),
      unpicked: exitsOf('onboarding_action', { action: '', exits }),
      allActions: Object.keys(ONBOARDING_ACTION_LABEL_KEYS),
    }),
  }),
  defineDemo<SaveMock>({
    id: 'saved-graph',
    title: 'Bot settings save the graph as last saved, never the unsaved canvas',
    mock: {
      nodes: [
        { id: 'trigger', kind: 'trigger', x: 80, y: 80, data: '{"trigger":"INBOUND_MESSAGE","keywords":"hi"}' },
        { id: 'welcome', kind: 'send_text', x: 80, y: 230, data: '{"text":"Hi {{contact.name}}, welcome to Duncit!"}' },
      ],
      edges: [{ id: 'e1', source: 'trigger', source_handle: 'next', target: 'welcome' }],
    },
    compute: ({ nodes, edges }) => savedGraphInputs(nodes, edges),
  }),
]);
