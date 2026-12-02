import { parseInputJson } from '../../openwa.resolver';

/** A tool's arguments arrive as JSON text: an object, nothing else. */
const refusal = (raw: string) => {
  try {
    parseInputJson(raw);
    return null;
  } catch (error) {
    const { message, extensions } = error as { message: string; extensions: { code: string } };
    return { message, code: extensions.code };
  }
};

describe('parseInputJson', () => {
  it('reads nothing given as no arguments', () => {
    expect(parseInputJson(null)).toEqual({});
    expect(parseInputJson(undefined)).toEqual({});
    expect(parseInputJson('   ')).toEqual({});
  });

  it('reads a JSON object as the arguments', () => {
    expect(parseInputJson('{"chatId":"919811112222","limit":5}')).toEqual({ chatId: '919811112222', limit: 5 });
  });

  it('refuses text that is not JSON', () => {
    expect(refusal('{chatId:')).toEqual({ message: 'input_json is not valid JSON.', code: 'BAD_USER_INPUT' });
  });

  it('refuses JSON that is not one object', () => {
    for (const raw of ['[1]', 'null', '5', '"text"']) {
      expect(refusal(raw)).toEqual({ message: 'input_json must be a JSON object of the tool’s arguments.', code: 'BAD_USER_INPUT' });
    }
  });

  it('refuses more than twenty thousand characters, and takes exactly that many', () => {
    const at = `{"t":"${'x'.repeat(20_000 - 8)}"}`;
    expect(at).toHaveLength(20_000);
    expect(parseInputJson(at)).toHaveProperty('t');
    expect(refusal(`${at} `)).toEqual({ message: 'input_json may be at most 20000 characters.', code: 'BAD_USER_INPUT' });
  });
});
