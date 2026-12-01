import { GraphQLError } from 'graphql';
import { NOT_CONNECTED_HELP, plainProblem, plainProblemOrNull, withPlainProblems } from '../../whatsapp.problems';

/** A gateway refusal as a person in the console reads it. */
const RAW = 'OpenWA GET /sessions/fe7a/messages/91886%40c.us/history?limit=100 failed (409): Session is not connected. The WhatsApp client is not ready.';

describe('plainProblem', () => {
  it('says where to connect the number when the session is not connected', () => {
    expect(plainProblem(RAW)).toBe(NOT_CONNECTED_HELP);
    expect(NOT_CONNECTED_HELP).toContain('Tools › WhatsApp Lead Generator');
  });

  it.each([
    ['(409): WhatsApp Web is reloading its page and the session is re-injecting.', /refreshing itself/],
    ['(429): ThrottlerException', /too many requests/],
    ['(401): Invalid API key', /Tech team/],
    ['(400): account restricted', /restricted this number/],
    ['(400): Recipient is not registered on WhatsApp', /not on WhatsApp/],
    ['(503): no answer', /too long to answer/],
    ['(500): boom', /Try again in a minute/],
  ])('explains %s', (answer, expected) => {
    const text = plainProblem(`OpenWA POST /sessions/s1/x failed ${answer}`);
    expect(text).toMatch(expected);
    expect(text).not.toMatch(/OpenWA|sessions|\(\d{3}\)/);
  });

  it('keeps text that is already in words, codes and nothing at all', () => {
    expect(plainProblem('The WhatsApp gateway could not be reached.')).toBe('The WhatsApp gateway could not be reached.');
    expect(plainProblem('NOT_CONNECTED')).toBe('NOT_CONNECTED');
    expect(plainProblemOrNull(null)).toBeNull();
    expect(plainProblemOrNull(undefined)).toBeNull();
    expect(plainProblemOrNull(RAW)).toBe(NOT_CONNECTED_HELP);
  });
});

describe('withPlainProblems', () => {
  const refusal = new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
  const operations = withPlainProblems({
    ok: async (_p: unknown, args: { n: number }) => args.n + 1,
    raw: async () => {
      throw new Error(RAW);
    },
    denied: () => {
      throw refusal;
    },
  });

  it('passes the answer and the arguments through', async () => {
    expect(await operations.ok(null, { n: 1 })).toBe(2);
  });

  it('answers a gateway refusal in plain words, with a code', async () => {
    await expect(operations.raw()).rejects.toMatchObject({ message: NOT_CONNECTED_HELP, extensions: { code: 'WA_SESSION_NOT_READY' } });
  });

  it('leaves every other error as it is', async () => {
    await expect(operations.denied()).rejects.toBe(refusal);
  });
});
