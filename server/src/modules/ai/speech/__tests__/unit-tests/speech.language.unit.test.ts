import { assertLanguage } from '../../job/speech.jobs';

describe('the language a transcription is asked for', () => {
  it.each([
    ['auto', 'auto'],
    [' Mixed ', 'mixed'],
    ['hinglish', 'hinglish'],
    ['HI', 'hi'],
  ])('takes %p as %p', (given, taken) => {
    expect(assertLanguage(given)).toBe(taken);
  });

  it('refuses anything else and says what it takes', () => {
    expect(() => assertLanguage('Hindi!')).toThrow('language must be auto, mixed, hinglish or a language code such as hi or en.');
  });
});
