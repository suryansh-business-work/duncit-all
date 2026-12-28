import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { costNote, isBlocked, ratesText, shortText } from '../../src/pages/campaigns/whatsapp/cost/cost-copy';
import { useMoney, type Money } from '../../src/pages/campaigns/whatsapp/cost/useMoney';
import { isPriced } from '../../src/pages/campaigns/whatsapp/cost/useWhatsappCost';
import { isReadable } from '../../src/pages/campaigns/whatsapp/cost/WalletAlerts';
import { asSent, isOurs, linksIn, messageLinks, savedLinks, sentLinks } from '../../src/pages/campaigns/whatsapp/message/links';
import { campaignOptions } from '../../src/pages/campaigns/whatsapp/message/picker-options';
import { campaignProblem } from '../../src/pages/campaigns/whatsapp/message/useAisensy';
import { withoutVariable, writableIn } from '../../src/pages/campaigns/whatsapp/message/coverage';
import { asFallback, giveFallback, hasFallback, knownVariables, mappedTo, namedIn, unknownIn, usedIn, variablesToCheck } from '../../src/pages/campaigns/whatsapp/message/variables';
import { costTiles, UNFINISHED } from '../../src/pages/campaigns/whatsapp/overview/overview-tiles';
import { rateCopy, savedPrice, windowLabel, WINDOWS, withFee } from '../../src/pages/campaigns/whatsapp/rates/rates-copy';
import { mayEditRates } from '../../src/pages/campaigns/whatsapp/rates/roles';
import { RATE_NUMBERS } from '../../src/pages/campaigns/whatsapp/rates/whatsapp-rates-form';
import { categoryLabel, dailyLimitLabel, failureLabel, pricePerMessage, qualityColor, qualityLabel, trackingLabel, unnamedText, variableLabel } from '../../src/pages/campaigns/whatsapp/whatsapp-copy';
import { useCampaignNumbers, type CampaignNumbers } from '../../src/pages/campaigns/rates';
import type { CampaignState } from '../../src/pages/campaigns/queries';
import { makeAudienceCheck, makeCampaignLink, makeCampaignStats } from '../mocks';
import {
  makeAisensyCampaign,
  makeAisensyTemplate,
  makeEstimate,
  makeLinkButton,
  makeRates,
  makeShortEstimate,
  makeWallet,
  makeWhatsappContent,
  OUR_BUTTON,
  TRACKED_BASE,
} from '../mocks/whatsapp-campaigns.mock';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const money: Money = renderHook(() => useMoney('₹')).result.current;
const numbers: CampaignNumbers = renderHook(() => useCampaignNumbers()).result.current;

describe('the links of a text', () => {
  it.each<[string, string[]]>([
    ['nothing here', []],
    ['See https://duncit.com/diwali', ['https://duncit.com/diwali']],
    ['See http://duncit.com/a, or https://duncit.com/b.', ['http://duncit.com/a', 'https://duncit.com/b']],
    ['(https://duncit.com/a)! [https://duncit.com/b]', ['https://duncit.com/a', 'https://duncit.com/b']],
    ['https://duncit.com/a https://duncit.com/a', ['https://duncit.com/a']],
    ['"https://duncit.com/a"<https://duncit.com/b>', ['https://duncit.com/a', 'https://duncit.com/b']],
    ['https://duncit.com/a?x=1&y=https://goa.test/b#c', ['https://duncit.com/a?x=1&y=https://goa.test/b#c']],
    ['https://duncit.com/a\nhttps://duncit.com/b', ['https://duncit.com/a', 'https://duncit.com/b']],
    ['https:// and http://x are not yet', []],
    ['https://ab', ['https://ab']],
  ])('%j', (text, links) => {
    expect(linksIn(text)).toEqual(links);
  });

  it('are the same ones the server finds', () => {
    // whatsapp.links.ts WEB_LINK, as it is there.
    const onServer = (text: string) => [...new Set(text.match(/https?:\/\/[^\s<>"']+[^\s<>"'.,!?)\]]/g) ?? [])];
    const texts = [
      'Book at https://duncit.com/pods?city=goa&utm=1, hurry!',
      'https://duncit.com/a.b.c...',
      "It's 'https://duncit.com/a' and https://duncit.com/b).",
      'http://localhost:2001/x and ftp://no.test and https://',
      'https://duncit.com/(a)',
    ];
    for (const text of texts) expect(linksIn(text)).toEqual(onServer(text));
  });

  it('are each swapped for the reader’s own, and nothing else is', () => {
    expect(asSent('See https://duncit.com/a, or https://duncit.com/ab.', 'OWN')).toBe('See OWN, or OWN.');
    expect(asSent('no link', 'OWN')).toBe('no link');
    // One that begins another, and one that is the start of our own.
    expect(asSent('https://server.duncit.com https://server.duncit.com/x', `${TRACKED_BASE}code`)).toBe(`${TRACKED_BASE}code ${TRACKED_BASE}code`);
  });
});

describe('a button of the template', () => {
  it('is one of ours when its link starts where ours do and takes a value', () => {
    expect(isOurs(OUR_BUTTON, TRACKED_BASE)).toBe(true);
    expect(isOurs(makeLinkButton(`${TRACKED_BASE}fixed`), TRACKED_BASE)).toBe(false);
    expect(isOurs(makeLinkButton('https://duncit.com/{{3}}'), TRACKED_BASE)).toBe(false);
    expect(isOurs(OUR_BUTTON, '')).toBe(false);
    expect(isOurs(undefined, TRACKED_BASE)).toBe(false);
  });
});

describe('the links of a message', () => {
  const template = makeAisensyTemplate({
    cta_buttons: [OUR_BUTTON, makeLinkButton('https://duncit.com/{{4}}', 'See city'), makeLinkButton('https://duncit.com/help', 'Help'), { type: 'PHONE_NUMBER', text: 'Call', url: '', url_param: 0 }],
  });
  const written = {
    template_params: [{ value: 'Hi' }, { value: 'https://duncit.com/a and https://duncit.com/a' }],
    buttons: [
      { index: 0, value: '', url: 'https://duncit.com/book' },
      { index: 1, value: 'pune', url: '' },
    ],
  };

  it('are in the text and on its buttons, with how much is known of who follows each', () => {
    expect(messageLinks(written, template, TRACKED_BASE)).toEqual([
      { key: 'https://duncit.com/a', url: 'https://duncit.com/a', tracking: 'PERSON', button: null },
      { key: 'button-0', url: 'https://duncit.com/book', tracking: 'PERSON', button: 'Book now' },
      { key: 'button-1', url: 'https://duncit.com/pune', tracking: 'BUTTON', button: 'See city' },
      { key: 'button-2', url: 'https://duncit.com/help', tracking: 'BUTTON', button: 'Help' },
    ]);
  });

  it('leave out a page nobody typed yet, and show a value that is still to come', () => {
    const none = { template_params: [], buttons: [] };
    expect(messageLinks(none, template, TRACKED_BASE).map(({ url }) => url)).toEqual(['https://duncit.com/{{4}}', 'https://duncit.com/help']);
    expect(messageLinks(none, null, TRACKED_BASE)).toEqual([]);
  });

  it('of a saved message are the ones it names itself', () => {
    const buttons = [
      { index: 0, value: '', url: 'https://duncit.com/book' },
      { index: 1, value: 'pune', url: '' },
    ];
    expect(savedLinks({ template_params: ['Hi', 'https://duncit.com/a'], buttons })).toEqual([
      { key: 'https://duncit.com/a', url: 'https://duncit.com/a', tracking: 'PERSON', button: null },
      { key: 'button-0', url: 'https://duncit.com/book', tracking: 'PERSON', button: '' },
    ]);
  });

  it('of one that went out are what the server tracked, by kind', () => {
    const link = (index: number, kind: string) => makeCampaignLink({ index, kind, url: `https://duncit.com/${index}` });
    expect(sentLinks([link(0, 'TEXT'), link(1, 'BUTTON'), link(2, 'CTA')]).map(({ key, tracking, button }) => [key, tracking, button])).toEqual([
      ['0', 'PERSON', null],
      ['1', 'PERSON', ''],
      ['2', 'BUTTON', ''],
    ]);
  });
});

describe('the variables of a value', () => {
  const known = knownVariables(['first_name', 'city']);

  it('are what stands between double braces, closed or not', () => {
    expect(namedIn('Hi {{first_name}} in {{city}}')).toEqual(['{{first_name}}', '{{city}}']);
    expect(namedIn('Hi {{first_name')).toEqual(['{{first_name']);
    expect(namedIn('Hi {first_name}')).toEqual([]);
  });

  it('are told from an end that nothing began, which the server refuses as well', () => {
    expect(namedIn('Hi }} there')).toEqual(['}}']);
    expect(namedIn('Hi {{first_name}} }}')).toEqual(['{{first_name}}', '}}']);
    expect(namedIn('}} {{city}} {{first_name')).toEqual(['}}', '{{city}}', '{{first_name']);
    expect(unknownIn('Hi {{first_name}}}}', known)).toBe('}}');
    expect(variablesToCheck([{ value: '{{first_name}} }}' }], known)).toEqual(['{{first_name}}']);
  });

  it('that do not exist are named, as far as anybody knows which do', () => {
    expect(unknownIn('Hi {{first_name}}', known)).toBeUndefined();
    expect(unknownIn('Hi {{first_name}} {{frist_name}}', known)).toBe('{{frist_name}}');
    expect(unknownIn('Hi {{ first_name }}', known)).toBe('{{ first_name }}');
    expect(unknownIn('Hi {{first_name', known)).toBe('{{first_name');
    expect(unknownIn('Hi {{frist_name}}', null)).toBeUndefined();
  });

  it('are asked about once each, and only they are: nobody is left out for what everybody reads', () => {
    expect(variablesToCheck([{ value: '{{first_name}} {{city}}' }, { value: 'Diwali' }, { value: '{{city}} {{nope}}' }], known)).toEqual(['{{city}}', '{{first_name}}']);
    expect(variablesToCheck([{ value: 'Diwali' }], known)).toBeUndefined();
    expect(variablesToCheck([], known)).toBeUndefined();
    expect(variablesToCheck([{ value: '{{first_name}}' }], null)).toBeUndefined();
  });

  it('may have a fallback, whose words change nothing about who is left out', () => {
    expect(unknownIn('Hi {{first_name|there}}', known)).toBeUndefined();
    expect(unknownIn('Hi {{frist_name|there}}', known)).toBe('{{frist_name|there}}');
    // The server reads no more than one, and no braces in it.
    expect(unknownIn('Hi {{first_name|a|b}}', known)).toBe('{{first_name|a|b}}');
    expect(unknownIn('Hi {{first_name|{a}}', known)).toBe('{{first_name|{a}}');
    const asked = (value: string) => variablesToCheck([{ value }], known);
    expect(asked('Hi {{first_name|there}}')).toEqual(asked('Hi {{first_name|you}}'));
    expect(asked('Hi {{first_name|there}}')).not.toEqual(asked('Hi {{first_name}}'));
    expect(asked('Hi {{first_name| }}')).toEqual(['{{first_name}}']);
  });

  it('are each read with the fallback they were given', () => {
    expect(usedIn('Hi {{first_name|there}}, {{city}} {{first_name}} {{nope}}', known)).toEqual([
      { token: '{{first_name|there}}', name: 'first_name', fallback: 'there' },
      { token: '{{city}}', name: 'city', fallback: '' },
    ]);
    expect(usedIn('{{first_name', known)).toEqual([]);
    expect(usedIn('{{first_name}}', null)).toEqual([]);
  });

  it('are what a value is filled from only when it is nothing else', () => {
    expect(mappedTo(' {{first_name|there}} ', known)?.name).toBe('first_name');
    expect(mappedTo('Hi {{first_name}}', known)).toBeNull();
    expect(mappedTo('{{first_name}}{{city}}', known)).toBeNull();
    expect(mappedTo('tonight', known)).toBeNull();
  });

  it('are given a fallback wherever they are named, and lose it again', () => {
    expect(giveFallback('Hi {{first_name}}, {{first_name|you}} in {{city}}', 'first_name', 'there')).toBe('Hi {{first_name|there}}, {{first_name|there}} in {{city}}');
    expect(giveFallback('{{first_name|there}}', 'first_name', '')).toBe('{{first_name}}');
    // What would end it early is not part of it.
    expect(giveFallback('{{first_name}}', 'first_name', 'a|{b}')).toBe('{{first_name|ab}}');
    expect(giveFallback('{{first_name}}', 'first_name', 'to you ')).toBe('{{first_name|to you }}');
  });

  it('are read as their fallbacks by somebody with nothing on record', () => {
    expect(asFallback('Hi {{first_name|there}} in {{city}}')).toBe('Hi there in {{city}}');
    expect([hasFallback('Hi {{first_name|there}}'), hasFallback('Hi {{first_name| }}'), hasFallback('Hi }} {{first_name'), hasFallback('Hi')]).toEqual([true, false, false, false]);
  });

  it('whose fallback is a link have it tracked', () => {
    const written = { template_params: ['{{city|https://duncit.com/cities}}'], buttons: [] };
    expect(savedLinks(written).map(({ url }) => url)).toEqual(['https://duncit.com/cities']);
  });
});

describe('how many have a variable', () => {
  const check = makeAudienceCheck({
    reachable: 135,
    skips: [
      { reason: 'MISSING_VARIABLE', count: 813 },
      { reason: 'OPTED_OUT', count: 2 },
    ],
    variables: [{ name: 'first_name', count: 135 }],
  });

  it('is said of everybody the message could be written to', () => {
    expect([writableIn(check), writableIn(makeAudienceCheck({ reachable: 10, skips: [] }))]).toEqual([948, 10]);
    expect(withoutVariable(check, 'first_name')).toBe(813);
  });

  it('is not known of one nobody was asked about, or before the answer', () => {
    expect([withoutVariable(check, 'city'), withoutVariable(null, 'city'), withoutVariable(undefined, 'city')]).toEqual([null, null, null]);
  });
});

describe('the AiSensy campaign picker', () => {
  const campaigns = [makeAisensyCampaign({ name: 'b_paused', status: 'Paused' }), makeAisensyCampaign({ name: 'c_live', status: 'Live' }), makeAisensyCampaign({ name: 'a_live', template_name: 'gone_tpl' })];

  it('offers what can be sent first, each with its template and what it is billed as', () => {
    expect(campaignOptions({ campaigns, templates: [makeAisensyTemplate()] }, '')).toEqual([
      { name: 'a_live', status: 'LIVE', template: 'gone_tpl', category: '', live: true },
      { name: 'c_live', status: 'Live', template: 'diwali_tpl', category: 'MARKETING', live: true },
      { name: 'b_paused', status: 'Paused', template: 'diwali_tpl', category: 'MARKETING', live: false },
    ]);
  });

  it('keeps the one a saved message has, whether or not AiSensy does', () => {
    expect(campaignOptions({ campaigns: [], templates: [] }, 'old_one')).toEqual([{ name: 'old_one', status: '', template: '', category: '', live: false }]);
    expect(campaignOptions({ campaigns, templates: [] }, 'c_live')).toHaveLength(3);
  });
});

describe('why an AiSensy campaign cannot be sent', () => {
  const catalogue = { campaigns: [makeAisensyCampaign()], templates: [makeAisensyTemplate()], loading: false, unreadable: false };
  const problem = (over: Partial<typeof catalogue> = {}, name = 'diwali_offer') => campaignProblem(t, { ...catalogue, ...over }, name);

  it('is nothing when it can', () => {
    expect(problem()).toBeNull();
    // AiSensy did not answer with its template: nobody can say it is not approved.
    expect(problem({ templates: [] })).toBeNull();
  });

  it.each<[Partial<typeof catalogue>, string, string]>([
    [{ loading: true }, 'other', 'Wait until AiSensy has answered.'],
    [{ unreadable: true }, 'other', 'AiSensy could not be read, so this cannot be sent now. It can be kept as a draft.'],
    [{}, 'other', 'AiSensy has no campaign by this name. Pick another, or create it.'],
    [{ campaigns: [makeAisensyCampaign({ status: 'Paused' })] }, 'diwali_offer', 'AiSensy says this campaign is Paused. Only a Live one can be sent.'],
    [{ templates: [makeAisensyTemplate({ status: 'REJECTED' })] }, 'diwali_offer', 'Meta has not approved its template. It is REJECTED.'],
  ])('%j: %s', (over, name, text) => {
    expect(problem(over, name)).toBe(text);
  });

  it('does not stop what was read already while AiSensy is read again', () => {
    expect(problem({ loading: true })).toBeNull();
  });
});

describe('what the codes are called', () => {
  it('names each kind of message, says when it is not known, and leaves a new one as it is', () => {
    expect(['MARKETING', 'utility', 'AUTHENTICATION', 'SERVICE', '', 'NEW'].map((category) => categoryLabel(t, category))).toEqual(['Marketing', 'Utility', 'Authentication', 'Service', 'Not known', 'NEW']);
  });

  it('names the number’s quality in words and a colour', () => {
    expect(['GREEN', 'yellow', 'RED', 'UNKNOWN', 'NEW'].map((quality) => [qualityLabel(t, quality), qualityColor(quality)])).toEqual([
      ['High', 'success'],
      ['Medium', 'warning'],
      ['Low', 'error'],
      ['Unknown', 'default'],
      ['NEW', 'default'],
    ]);
  });

  it('says how many people a day only when the limit is a number', () => {
    const says = (daily_limit: number | null, daily_limit_state: string) => dailyLimitLabel(t, numbers, { daily_limit, daily_limit_state });
    expect([says(2_000, 'LIMITED'), says(null, 'UNLIMITED'), says(null, 'NOT_SET'), says(null, 'UNKNOWN'), says(null, 'NEW')]).toEqual(['2,000', 'Unlimited', 'Not set', 'Unknown', 'Unknown']);
  });

  it('names each variable, leaves one the server has since added as it is, and says whether people with no name get it', () => {
    expect(['first_name', 'last_name', 'full_name', 'record_name', 'city', 'area', 'state', 'pod'].map((name) => variableLabel(t, name))).toEqual([
      'First name',
      'Last name',
      'Full name',
      'Name on the record',
      'City',
      'Area',
      'State',
      'pod',
    ]);
    expect([unnamedText(t, true), unnamedText(t, false)]).toEqual(['Included', 'Left out']);
  });

  it('says how much is known of who followed a link', () => {
    expect([trackingLabel(t, 'PERSON'), trackingLabel(t, 'BUTTON')]).toEqual(['Tracked per person', 'Counted by AiSensy']);
  });
});

describe('money', () => {
  it('is an amount to the paisa and a price as fine as it is', () => {
    expect(money.amount(1234.5)).toBe('₹1,234.50');
    expect(money.amount(-71.72)).toBe('-₹71.72');
    expect([1, 1.09, 0.145, 0.7846].map((price) => pricePerMessage(price, '₹', 'en-IN'))).toEqual(['₹1.00', '₹1.09', '₹0.145', '₹0.7846']);
  });
});

describe('where the rates are from', () => {
  const show = (time: string) => `on ${time}`;
  it.each([
    [makeRates({ updated_at: null }), 'Nobody has set these rates yet.'],
    [makeRates({ updated_at: '28 Nov' }), 'Set by hand, on 28 Nov.'],
    [makeRates({ updated_at: '28 Nov', source: 'AISENSY' }), 'Read from AiSensy’s bills, on 28 Nov.'],
  ])('%#', (rates, text) => {
    expect(ratesText(t, rates, show)).toBe(text);
  });
});

describe('a wallet that cannot pay for it', () => {
  const short = makeShortEstimate();
  const missing = 'The wallet has ₹700.00 and this costs about ₹771.72. That is ₹71.72 short.';

  it('stops a start now, where the settings say so, and nothing else', () => {
    expect(isBlocked(short, 'NOW', true)).toBe(true);
    expect(isBlocked(short, 'NOW', false)).toBe(false);
    expect(isBlocked(short, 'LATER', true)).toBe(false);
    expect(isBlocked(short, 'DRAFT', true)).toBe(false);
    expect(isBlocked(makeEstimate(), 'NOW', true)).toBe(false);
    expect(isBlocked(makeEstimate({ enough: null, balance_after: null }), 'NOW', true)).toBe(false);
    expect(isBlocked(null, 'NOW', true)).toBe(false);
  });

  it.each([
    ['NOW', true, `${missing} It cannot start now. Add credit in AiSensy and refresh, or schedule it.`],
    ['LATER', true, `${missing} When its time comes it pauses, unless there is enough by then.`],
    ['NOW', false, `${missing} AiSensy refuses the messages it cannot charge for.`],
    ['LATER', false, `${missing} AiSensy refuses the messages it cannot charge for.`],
    ['DRAFT', true, missing],
  ] as const)('%s, held to it %s', (when, strict, text) => {
    expect(shortText(t, short, money, when, strict)).toBe(text);
  });

  it('is not said of one that can, or that nobody could read', () => {
    expect(shortText(t, makeEstimate(), money, 'NOW', true)).toBe('');
    expect(shortText(t, makeEstimate({ enough: null, balance_after: null }), money, 'NOW', true)).toBe('');
    expect(shortText(t, makeEstimate({ enough: false, balance_after: null }), money, 'NOW', true)).toBe('');
  });

  it('is told apart from one that could not be read', () => {
    expect(isReadable(makeWallet())).toBe(true);
    expect(isReadable(makeWallet({ configured: false, error: 'NOT_CONFIGURED' }))).toBe(false);
    expect(isReadable(makeWallet({ error: 'HTTP 500' }))).toBe(false);
  });

  it('has a price only for what AiSensy could name', () => {
    expect([isPriced(makeEstimate()), isPriced(makeEstimate({ category: '' })), isPriced(null)]).toEqual([true, false, false]);
    expect(costNote(t, '₹771.72')).toBe('It costs about ₹771.72 from the AiSensy wallet.');
  });
});

describe('the rates', () => {
  it('may be changed by who answers for them', () => {
    expect(['SUPER_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER', 'CITY_ADMIN', 'LOGS_MANAGER'].map((role) => mayEditRates([role]))).toEqual([true, true, true, false, false]);
    expect([mayEditRates(null), mayEditRates(undefined), mayEditRates([])]).toEqual([false, false, false]);
  });

  it('each have a name and say what they do', () => {
    const copies = RATE_NUMBERS.map((name) => rateCopy(t, name));
    expect(new Set(copies.map(({ label }) => label)).size).toBe(RATE_NUMBERS.length);
    expect(copies.every(({ label, hint }) => !label.includes('marketing.') && !hint.includes('marketing.'))).toBe(true);
    expect(WINDOWS.map((days) => windowLabel(t, days))).toEqual(['Last 7 days', 'Last 30 days', 'Last 90 days']);
  });

  it('are what a message costs with the fee on top, and nothing for what is free', () => {
    const rates = makeRates({ platform_fee_per_msg: 0.5 });
    expect([withFee(1, 0.5), withFee(0, 0.5)]).toEqual([1.5, 0]);
    expect([savedPrice('MARKETING', rates), savedPrice('UTILITY', rates), savedPrice('AUTHENTICATION', rates), savedPrice('SERVICE', rates), savedPrice('NEW', rates)]).toEqual([1.59, 0.645, 0, 0, null]);
  });
});

describe('why messages failed', () => {
  it('is said in plain words for each code with a known meaning, and in WhatsApp’s own for any other', () => {
    const codes = ['130429', '130472', '131026', '131030', '131042', '131047', '131048', '131049', '131050', '132000', '132001', '132015', '132016'];
    const labels = codes.map((code) => failureLabel(t, { code, reason: 'raw' }));
    expect(new Set(labels).size).toBe(codes.length);
    expect(labels.some((label) => label === 'raw' || label.includes('marketing.'))).toBe(false);
    expect(failureLabel(t, { code: '131049', reason: 'raw' })).toContain('Wait at least a day');
    expect(failureLabel(t, { code: '', reason: 'Not on WhatsApp' })).toBe('Not on WhatsApp');
    expect(failureLabel(t, { code: '', reason: '' })).toBe('WhatsApp gave no reason');
  });
});

describe('what a campaign has cost', () => {
  const tiles = (over: { state?: CampaignState; stats?: Parameters<typeof makeCampaignStats>[0]; whatsapp?: Parameters<typeof makeWhatsappContent>[0]; wallet?: ReturnType<typeof makeWallet> | null } = {}) =>
    costTiles({
      t,
      numbers,
      money,
      state: over.state ?? 'SENT',
      stats: makeCampaignStats({ sent: 900, clicked: 90, conversions: 9, cost: 981, ...over.stats }),
      whatsapp: makeWhatsappContent(over.whatsapp),
      wallet: over.wallet ?? null,
    }).map(({ key, value, hint }) => [key, value, hint]);

  it('is its cost, its rate, and what a click and a conversion came to', () => {
    expect(tiles()).toEqual([
      ['spent', '₹981.00', 'Estimate for 900 messages sent, before tax. AiSensy has not billed them yet.'],
      ['rate', '₹1.09', 'Marketing'],
      ['per-click', '₹10.90', 'Over the people who followed a link'],
      ['per-conversion', '₹109.00', 'Over bookings, payments and sign-ups'],
      ['wallet-before', '₹5,000.00', 'What AiSensy held then'],
    ]);
  });

  it('is what AiSensy billed once that is known, and what a delivered message came to', () => {
    expect(tiles({ stats: { sent: 26, cost: 26.58 }, whatsapp: { billed_cost: 26.58, billed_messages: 20 } }).slice(0, 2)).toEqual([
      ['spent', '₹26.58', 'Billed by AiSensy for 20 delivered messages'],
      ['rate', '₹1.329', 'Marketing'],
    ]);
    expect(tiles({ whatsapp: { billed_cost: 0, billed_messages: 0 } }).slice(0, 2)).toEqual([
      ['spent', '₹0.00', 'Billed by AiSensy for 0 delivered messages'],
      ['rate', '—', 'Marketing'],
    ]);
  });

  it('says nothing it does not know', () => {
    expect(tiles({ stats: { sent: 1, clicked: 0, conversions: 2, cost: 0 }, whatsapp: { msg_rate: 0, template_category: '', wallet_before: null } })).toEqual([
      ['spent', '₹0.00', 'Estimate for 1 message sent, before tax. AiSensy has not billed it yet.'],
      ['rate', '—', 'Not known'],
      ['per-click', '—', 'Over the people who followed a link'],
      ['per-conversion', '—', 'Over bookings, payments and sign-ups'],
      ['wallet-before', '—', 'Not read when it started'],
    ]);
  });

  it('has more to say while it is not over: what is still to pay, the wallet and the day’s limit', () => {
    expect(tiles({ state: 'SENDING', stats: { pending: 100 }, wallet: makeWallet() }).slice(5)).toEqual([
      ['to-come', '₹109.00', 'For the 100 people left, before tax'],
      ['wallet-now', '₹5,000.00', 'What AiSensy holds'],
      ['daily-limit', '1,000', 'Per rolling 24h, shared across the business portfolio (TIER_1K)'],
    ]);
    expect(tiles({ state: 'PAUSED', stats: { pending: 1 }, wallet: makeWallet({ daily_limit: null }) }).slice(5)).toEqual([
      ['to-come', '₹1.09', 'For the 1 person left, before tax'],
      ['wallet-now', '₹5,000.00', 'What AiSensy holds'],
    ]);
    expect(tiles({ state: 'SCHEDULED', stats: { pending: 0 } })).toHaveLength(5);
    expect(tiles({ state: 'SENDING', stats: { pending: 5 }, whatsapp: { msg_rate: 0 } })).toHaveLength(5);
    expect([...UNFINISHED]).toEqual(['SCHEDULED', 'SENDING', 'PAUSED']);
  });
});
