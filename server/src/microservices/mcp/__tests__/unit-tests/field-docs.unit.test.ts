/**
 * The MCP argument docs against the REAL catalog: every documented tool and
 * argument exists, a documented feature leaves nothing undescribed, and a limit
 * is the server's own — so a value the console's form refuses is refused here
 * with the same rule, and one it accepts is never refused.
 */
import { print } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { OFFER_LIMITS } from '@modules/engagement/commissionOffer/commissionOffer.validator';
import { OFFER_TABLE } from '@modules/engagement/commissionOffer/commissionOffer.tables';
import { MAX_CHUNKS } from '@modules/platform/uploadedFile/uploadSession.service';
import { createCouponSchema } from '@modules/finance/coupon/coupon.validator';
import { sendTimedOfferSchema } from '@modules/finance/coupon/timedOffer.validator';
import { cleanDecision } from '@modules/venues/hostVenue/hostVenue.decision';
import { cleanHostVenue } from '@modules/venues/hostVenue/hostVenue.input';
import { checkedIssue } from '@modules/support/ticket/ticket.orderItem';
import { ORDER_ITEM_ISSUE_LIMITS } from '@modules/support/ticket/ticket.orderItem.model';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { FIELD_DOCS, fieldDocOf, missingPaths, withFieldDoc } from '../../catalog/field-docs';
import type { JsonSchema, ToolInputSchema } from '../../catalog/json-schema';
import { tableText } from '../../catalog/docs/table-text';
import { checkArguments } from '../../execute/schema-check';
import { META_PARAMS } from '../../mcp.constants';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const tools = new Map<string, GraphQLTool>(
  getCatalog().tools.flatMap((tool) => (tool.source === 'graphql' ? [[`${tool.kind}:${tool.field}`, tool] as const] : []))
);
const tool = (key: string): GraphQLTool => {
  const found = tools.get(key);
  if (!found) throw new Error(`no tool ${key}`);
  return found;
};

/** Every argument path of a schema with no description, shared meta parameters left out. */
function undescribed(schema: JsonSchema, path = ''): string[] {
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = [...undescribed(property, `${here}.`), ...(property.items ? undescribed(property.items, `${here}[].`) : [])];
    return property.description ? inner : [here, ...inner];
  });
}

describe('every documented field', () => {
  it.each([...FIELD_DOCS.keys()])('%s is a tool, with every argument it documents', (key) => {
    const doc = FIELD_DOCS.get(key);
    expect(doc && missingPaths(tool(key).inputSchema, doc)).toEqual([]);
  });

  it('is shown with its own summary', () => {
    for (const [key, doc] of FIELD_DOCS) {
      if (doc.summary) expect(tool(key).description).toContain(doc.summary);
    }
  });
});

describe('a feature documented whole', () => {
  const MODULES = new Set(['commissionOfferTypeDefs', 'commissionOfferAdminTypeDefs']);
  const documented = [...tools.values()].filter((each) => MODULES.has(each.module));

  it('is every tool of it', () => {
    expect(documented.map((each) => each.name).sort((a, b) => a.localeCompare(b))).toEqual([
      'loyalty_add_commission_offer_members',
      'loyalty_commission_offer',
      'loyalty_commission_offer_add_preview',
      'loyalty_commission_offer_candidates',
      'loyalty_commission_offer_groups',
      'loyalty_commission_offer_members_table',
      'loyalty_commission_offer_stats',
      'loyalty_commission_offer_usages_table',
      'loyalty_commission_offers_table',
      'loyalty_create_commission_offer',
      'loyalty_delete_commission_offer',
      'loyalty_remove_commission_offer_member',
      'loyalty_resend_commission_offer_messages',
      'loyalty_set_commission_offer_status',
      'loyalty_update_commission_offer',
      'pods_my_commission_offers',
    ]);
  });

  it.each(documented.map((each) => [each.name, each] as const))('%s leaves no argument undescribed', (_name, each) => {
    expect(undescribed(each.inputSchema)).toEqual([]);
  });

  it('says what every charge and group means', () => {
    const input = tool('MUTATION:createCommissionOffer').inputSchema.properties.input;
    expect(input.properties?.components.items?.description).toContain("CLUB_ADMIN: The club admin's cut");
    const groups = tool('MUTATION:addCommissionOfferMembers').inputSchema.properties.input.properties?.groups;
    expect(groups?.items?.description).toContain('NEW_HOSTS: Approved hosts who have never hosted a pod.');
  });
});

describe('the WhatsApp bot tools, documented whole', () => {
  const bots = [...tools.values()].filter((each) => each.module === 'whatsappBotTypeDefs');

  it('are every tool of the module', () => {
    expect(bots.map((each) => each.name).sort((a, b) => a.localeCompare(b))).toEqual([
      'ai_aisensy_numbers',
      'ai_check_aisensy_number',
      'ai_pause_whatsapp_bot_chat',
      'ai_release_whatsapp_bot_chat',
      'ai_remove_aisensy_number',
      'ai_save_aisensy_number',
      'ai_set_whatsapp_bot_numbers',
      'ai_whatsapp_bot_events_table',
      'ai_whatsapp_bot_mcp_calls_table',
      'ai_whatsapp_bot_numbers',
      'ai_whatsapp_bot_sessions_table',
    ]);
  });

  it.each(bots.map((each) => [each.name, each] as const))('%s leaves no argument undescribed', (_name, each) => {
    expect(undescribed(each.inputSchema)).toEqual([]);
  });

  it('tells an AI that AiSensy keys are never taken over MCP', () => {
    const input = tool('MUTATION:saveAisensyNumber').inputSchema.properties.input;
    expect(input.properties?.api_key.description).toContain('Never over MCP');
    expect(input.properties?.project_api_key.description).toContain('Never over MCP');
  });

  it('holds the takeover hours to the range the server checks', () => {
    const takeover = tool('MUTATION:saveAutomationFlow').inputSchema.properties.input.properties?.takeover_hours;
    expect(takeover).toMatchObject({ minimum: 0, maximum: 168 });
  });
});

describe('the limits', () => {
  const offer = (over: Record<string, unknown> = {}) => ({
    name: 'Diwali',
    discount_pct: 100,
    components: ['PLATFORM_FEE'],
    pods_per_member: 5,
    starts_at: '2030-12-01T00:00:00+05:30',
    ends_at: '2030-12-31T00:00:00+05:30',
    ...over,
  });
  const problems = (over: Record<string, unknown>) =>
    checkArguments(tool('MUTATION:createCommissionOffer').inputSchema, { input: offer(over), mcp_reason: 'a test' }, true).map(({ path, message }) => [path, message]);

  it('accept exactly what the form accepts', () => {
    expect(problems({})).toEqual([]);
    expect(problems({ discount_pct: OFFER_LIMITS.discountMin, pods_per_member: OFFER_LIMITS.podsMax })).toEqual([]);
    expect(problems({ name: 'x'.repeat(OFFER_LIMITS.nameMax), description: 'x'.repeat(OFFER_LIMITS.descriptionMax) })).toEqual([]);
  });

  it.each([
    ['input.discount_pct', { discount_pct: OFFER_LIMITS.discountMax + 1 }],
    ['input.discount_pct', { discount_pct: 0 }],
    ['input.discount_pct', { discount_pct: 12.5 }],
    ['input.pods_per_member', { pods_per_member: OFFER_LIMITS.podsMax + 1 }],
    ['input.pods_per_member', { pods_per_member: 0 }],
    ['input.name', { name: 'ab' }],
    ['input.name', { name: 'x'.repeat(OFFER_LIMITS.nameMax + 1) }],
    ['input.description', { description: 'x'.repeat(OFFER_LIMITS.descriptionMax + 1) }],
    ['input.components[0]', { components: ['GST'] }],
  ])('refuse %s naming the field, before anything runs: %j', (path, over) => {
    expect(problems(over).map(([at]) => at)).toContain(path);
  });

  it('are the server’s own for a file sent in parts', () => {
    const { total_chunks, chunk_index } = {
      ...tool('MUTATION:startChunkedUpload').inputSchema.properties,
      ...tool('MUTATION:uploadFileChunk').inputSchema.properties,
    };
    expect([total_chunks.minimum, total_chunks.maximum]).toEqual([1, MAX_CHUNKS]);
    expect([chunk_index.minimum, chunk_index.maximum]).toEqual([0, MAX_CHUNKS - 1]);
  });

  it('keep the schema’s own description when the doc only limits', () => {
    const { properties } = tool('MUTATION:updateOpenAiModelLimits').inputSchema.properties.input;
    expect([properties?.shutdown_warn_days.minimum, properties?.shutdown_warn_days.maximum]).toEqual([1, 365]);
  });
});

describe('withFieldDoc', () => {
  const schema: ToolInputSchema = {
    type: 'object',
    properties: { ids: { type: 'array', items: { type: 'string' } }, plain: { type: 'string', description: 'As it was.' } },
  };

  it('describes an argument, and each item of a list', () => {
    const described = withFieldDoc(schema, { args: { ids: 'Which ones.', 'ids[]': { text: 'One id.', minLength: 3 } } });
    expect(described.properties.ids).toEqual({ type: 'array', description: 'Which ones.', items: { type: 'string', description: 'One id.', minLength: 3 } });
    expect(described.properties.plain).toBe(schema.properties.plain);
  });

  it('adds limits and leaves the description alone when the doc has none', () => {
    expect(withFieldDoc(schema, { args: { plain: { maxLength: 5 } } }).properties.plain).toEqual({ type: 'string', description: 'As it was.', maxLength: 5 });
  });

  it('changes nothing for a path that leads nowhere, or with no doc', () => {
    const lost = { args: { gone: 'x', 'plain[]': 'y', 'ids[].deeper': 'z' } };
    expect(withFieldDoc(schema, lost).properties).toEqual(schema.properties);
    expect(missingPaths(schema, lost)).toEqual(['gone', 'plain[]', 'ids[].deeper']);
    expect(withFieldDoc(schema, undefined)).toEqual(schema);
    expect(missingPaths(schema, {})).toEqual([]);
  });

  it('knows no doc for a field nobody documented', () => {
    expect(fieldDocOf('QUERY', 'podsTable')).toBeUndefined();
    expect(fieldDocOf('MUTATION', 'myCommissionOffers')).toBeUndefined();
  });
});

describe('tableText', () => {
  it('names the columns a table really has', () => {
    expect(tableText(OFFER_TABLE, 'name and description')).toBe(
      'Search matches name and description. Sort by name, status, discount_pct, pods_per_member, starts_at, ends_at, created_at. ' +
        'Filter by name (string), status (enum), discount_pct (number), pods_per_member (number), starts_at (date), ends_at (date), created_at (date).'
    );
  });
});

describe('tools touched by the GST setup, the store without coins and the door QR', () => {
  it('never read out the door code of a ticket, as text or as a picture', () => {
    expect(print(tool('QUERY:eventTicket').document)).toContain('eventTicket');
    const leaking = [...tools.values()].filter((each) => /\bqr_token(_image)?\b/.test(print(each.document))).map((each) => each.name);
    expect(leaking).toEqual([]);
  });

  it('says a pet-store order spends no Duncit Coins', () => {
    const order = tool('MUTATION:storePlaceOrder');
    expect(order.description).toContain('The store takes no Duncit Coins.');
    expect(order.description).not.toContain('redeem_coins spends');
    expect(order.inputSchema.properties.input.properties?.redeem_coins.description).toBe('Ignored: the store takes no Duncit Coins. Leave it out.');
  });

  it.each(['MUTATION:updateGstRegistration', 'MUTATION:updateFinanceSettings'])('%s points its ticket GST percent at the per-payment rates', (key) => {
    expect(tool(key).inputSchema.properties.input.properties?.gst_pct.description).toContain('switched on in updateGstSetup');
  });

  it('says which rate food is charged while the restaurant type is on', () => {
    expect(tool('MUTATION:updateFoodTaxDefaults').description).toContain('RESTAURANT_ORDER');
  });

  it.each(['MUTATION:saveEcommBrand', 'MUTATION:adminUpdateEcommBrand'])('%s states the TAN shape, with no length rule the server does not have', (key) => {
    const tan = tool(key).inputSchema.properties.input.properties?.tan;
    expect(tan?.description).toContain('4 letters, 5 digits, 1 letter');
    expect(tan?.maxLength).toBeGreaterThan(10);
  });
});

/** The problems schema-check finds with a write to this tool, as `kind:path`. */
const refused = (key: string, args: Record<string, unknown>) =>
  checkArguments(tool(key).inputSchema, args, true).map((problem) => `${problem.kind}:${problem.path}`);

describe('a timed offer', () => {
  const offer = {
    request_key: 'offer-2027-01-02',
    title: 'Weekend offer',
    message: 'Twenty percent off every pod',
    code: 'WEEKEND20',
    discount_pct: 20,
    duration_minutes: 120,
    audience: 'ALL',
    per_user_limit: 1,
    max_uses: 100,
    min_order_amount: 0,
  };
  const send = (over: Record<string, unknown>) => refused('MUTATION:sendTimedOffer', { input: { ...offer, ...over } });
  const serverTakes = (over: Record<string, unknown>) => {
    const input = { ...offer, ...over };
    return (
      sendTimedOfferSchema.safeParse(input).success &&
      createCouponSchema.safeParse({ ...input, description: input.title, scope: 'GLOBAL' }).success
    );
  };

  it('is accepted when the server accepts it', () => {
    expect(send({})).toEqual([]);
    expect(serverTakes({})).toBe(true);
  });

  it.each([
    ['request_key', 'short', 'length'],
    ['request_key', 'k'.repeat(65), 'length'],
    ['code', 'AB', 'length'],
    ['code', 'A'.repeat(31), 'length'],
    ['per_user_limit', 0, 'range'],
    ['max_uses', 0, 'range'],
    ['min_order_amount', -1, 'range'],
  ])('refuses a %s of %p before anything runs, as the server would', (field, value, kind) => {
    expect(send({ [field]: value })).toEqual([`${kind}:input.${field}`]);
    expect(serverTakes({ [field]: value })).toBe(false);
  });
});

describe('an external venue', () => {
  const venue = { name: 'The Terrace', address: '12 MG Road, Lucknow' };
  const decide = (over: Record<string, unknown>) =>
    refused('MUTATION:decideHostVenueReview', { pod_doc_id: 'p1', approve: false, reasons: ['OTHER'], ...over });

  it('holds the reviewer’s words to the length the server takes', () => {
    const longest = 'a'.repeat(500);
    expect(decide({ reason: longest })).toEqual([]);
    expect(cleanDecision({ approve: false, reasons: ['OTHER'], reason: longest }).note).toBe(longest);
    expect(decide({ reason: `${longest}a` })).toEqual(['length:reason']);
    expect(() => cleanDecision({ approve: false, reasons: ['OTHER'], reason: `${longest}a` })).toThrow('within 500');
  });

  it.each(['MUTATION:createPod', 'MUTATION:createPartnerPod', 'MUTATION:publishPodDraft', 'MUTATION:hostResubmitPod'])(
    '%s holds the venue a host describes to the server’s lengths',
    (key) => {
      const schema = tool(key).inputSchema.properties.input.properties?.host_venue;
      expect(schema?.properties?.name).toMatchObject({ minLength: 2, maxLength: 120 });
      expect(schema?.properties?.address?.maxLength).toBe(300);
      expect(schema?.properties?.landmark?.maxLength).toBe(120);
      expect(schema?.properties?.google_place_id?.maxLength).toBe(300);
      expect(schema?.properties?.image_urls?.description).toContain('At most 6');
    }
  );

  it.each([
    ['name', 'A'],
    ['name', 'a'.repeat(121)],
    ['address', 'a'.repeat(301)],
    ['landmark', 'a'.repeat(121)],
    ['google_place_id', 'a'.repeat(301)],
  ])('a %s the schema refuses is one the server refuses too', (field, value) => {
    const schema = tool('MUTATION:createPartnerPod').inputSchema.properties.input.properties?.host_venue as ToolInputSchema;
    const details = { ...venue, [field]: value };
    expect(checkArguments(schema, details, true).map((problem) => `${problem.kind}:${problem.path}`)).toEqual([`length:${field}`]);
    expect(() => cleanHostVenue(details)).toThrow();
  });

  it('tells a staff and a club admin create that only a host adds one', () => {
    for (const key of ['MUTATION:createPod', 'MUTATION:clubAdminCreatePod']) {
      expect(tool(key).inputSchema.properties.input.properties?.host_venue?.description).toMatch(/refused/i);
    }
  });
});

describe('the studio splash', () => {
  const splash = { splash_url: '', splash_type: 'IMAGE', splash_fold_url: '', splash_fold_type: 'VIDEO' };
  const save = (over: Record<string, unknown>) => refused('MUTATION:updateStudioSplash', { app: 'HOST', input: { ...splash, ...over } });

  it('can be saved with no art, which is how it is cleared', () => {
    expect(save({})).toEqual([]);
  });

  it('takes only an image or a video', () => {
    expect(save({ splash_type: 'GIF', splash_fold_type: '' })).toEqual(['blank:input.splash_fold_type', 'enum:input.splash_type']);
  });
});

describe('a studio login background', () => {
  const background = {
    login_background_image_enabled: true,
    login_background_image_url: 'https://cdn.duncit.com/login.jpg',
    login_background_video_enabled: false,
    login_background_video_url: '',
  };

  it('can be saved with no video, which is how it is cleared', () => {
    expect(refused('MUTATION:updateStudioLoginBackground', { app: 'HOST', input: background, mcp_reason: 'a test' })).toEqual([]);
  });
});

describe('a report about a bought item', () => {
  const report = {
    order_id: '64b000000000000000000001',
    product_id: '64b000000000000000000002',
    issue_type: 'DAMAGED',
    photos: ['https://cdn.duncit.com/item.jpg'],
  };
  const send = (description: string) =>
    refused('MUTATION:createOrderItemTicket', { input: { ...report, description }, mcp_reason: 'a test' });

  it('needs as long a description as the server does', () => {
    const short = 'x'.repeat(ORDER_ITEM_ISSUE_LIMITS.descriptionMin - 1);
    expect(send(short)).toEqual(['length:input.description']);
    expect(() => checkedIssue({ description: short, photos: report.photos })).toThrow(/at least/);
    const enough = 'x'.repeat(ORDER_ITEM_ISSUE_LIMITS.descriptionMin);
    expect(send(enough)).toEqual([]);
    expect(checkedIssue({ description: enough, photos: report.photos }).description).toBe(enough);
  });
});
