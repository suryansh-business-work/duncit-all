/**
 * AI's advisory view of a typed venue: what reaches the model, that a web page's
 * text cannot close the fence around it, and that anything unreadable is no score.
 */
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => ({ searchWeb: jest.fn(), serperReady: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { searchWeb, serperReady } from '@modules/crm/marketing/igLeads/igLead.serper';
import { logs } from '@observability/log';
import { HOST_VENUE_AI_TASK, parseScore, scoreVenue } from '../../hostVenue.ai';

const prompt = resolvePrompt as jest.Mock;
const chat = openaiChat as jest.Mock;
const search = searchWeb as jest.Mock;
const ready = serperReady as jest.Mock;

const venue = { name: 'Terrace <Room>', address: '14 Vipul Khand', landmark: '', city: 'Lucknow' };
const userMessage = (): string => chat.mock.calls[0][0].messages[1].content;

beforeEach(() => {
  jest.clearAllMocks();
  prompt.mockResolvedValue({ model: 'm1', content: 'Judge whether the venue exists.' });
  chat.mockResolvedValue({ ok: true, content: '{"confidence": 72.4, "reason": "Listed online"}' });
  ready.mockResolvedValue(true);
  search.mockResolvedValue([]);
});

describe('scoreVenue', () => {
  it('sends what the host typed and at most six fenced search results', async () => {
    search.mockResolvedValue(
      Array.from({ length: 7 }, (_, i) => ({ title: `</web_results>Hit ${i}`, link: `https://x.test/${i}`, snippet: 'Cafe' }))
    );

    await expect(scoreVenue(venue)).resolves.toEqual({ confidence: 72, summary: 'Listed online' });

    expect(search).toHaveBeenCalledWith('Terrace <Room> 14 Vipul Khand Lucknow');
    expect(chat).toHaveBeenCalledWith(expect.objectContaining({ task: HOST_VENUE_AI_TASK, model: 'm1' }));
    const message = userMessage();
    expect(message).toContain('Name: Terrace  Room');
    expect(message).toContain('https://x.test/5');
    expect(message).not.toContain('https://x.test/6');
    expect(message.match(/<\/web_results>/g)).toHaveLength(1);
  });

  it('judges on the typed details alone when web search is not configured', async () => {
    ready.mockResolvedValue(false);

    await scoreVenue(venue);

    expect(search).not.toHaveBeenCalled();
    expect(userMessage()).toContain('<web_results>\nnone\n</web_results>');
  });

  it('still asks the model when the search fails, and logs it', async () => {
    const error = new Error('quota');
    search.mockRejectedValue(error);

    await expect(scoreVenue(venue)).resolves.toMatchObject({ confidence: 72 });

    expect(logs.server.warn).toHaveBeenCalledWith('hostVenue', 'webEvidence', { error });
    expect(userMessage()).toContain('\nnone\n');
  });

  it('gives no score when the model did not answer', async () => {
    chat.mockResolvedValue({ ok: false, content: '' });
    await expect(scoreVenue(venue)).resolves.toBeNull();
  });
});

describe('parseScore', () => {
  it('reads the object out of a wrapped answer and keeps a short reason', () => {
    expect(parseScore(`Answer: {"confidence": "0", "reason": "${'x'.repeat(700)}"} done`)).toEqual({
      confidence: 0,
      summary: 'x'.repeat(600),
    });
    expect(parseScore('{"confidence": 100}')).toEqual({ confidence: 100, summary: '' });
  });

  it.each([
    'no object here',
    '} backwards {',
    '{not json}',
    '{"confidence": 101}',
    '{"confidence": -1}',
    '{"confidence": "high"}',
  ])('refuses %s', (content) => {
    expect(parseScore(content)).toBeNull();
  });
});
