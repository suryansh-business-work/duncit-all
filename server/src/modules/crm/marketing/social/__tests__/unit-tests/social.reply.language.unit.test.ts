import { REPLY_LANGUAGES, SPOKEN_LANGUAGES, detectLanguage, languageOf, writtenIn } from '../../social.reply.language';

describe('languageOf', () => {
  it.each([
    ['Sunday ka pod kitne ka hai?', 'HINGLISH'],
    ['Bhai price bata do', 'HINGLISH'],
    ['Is this pod free hai kya', 'HINGLISH'],
    ['mujhe join karna hai, kaise karu', 'HINGLISH'],
    ['KYA BEGINNERS AA SAKTE HAIN?', 'HINGLISH'],
    ['Hi, is this open to beginners?', 'ENGLISH'],
    ['How much does it cost', 'ENGLISH'],
    // One borrowed Hindi word in an English sentence does not make it Hinglish.
    ['Hi bhai, what is the price of this and where can we book', 'ENGLISH'],
    ['क्या यह पॉड फ्री है?', 'HINDI'],
    // Hindi with an English word in it is still Hindi.
    ['मुझे pickleball pod के बारे में बताइए', 'HINDI'],
    ['मला या पॉडबद्दल सांगा, किती वाजता आहे?', 'MARATHI'],
    ['এই পডের দাম কত?', 'BENGALI'],
    ['આ પોડ ક્યારે છે?', 'GUJARATI'],
    ['ಈ ಪಾಡ್ ಯಾವಾಗ?', 'KANNADA'],
    ['ഇത് എപ്പോഴാണ്?', 'MALAYALAM'],
    ['ଏହା କେବେ?', 'ODIA'],
    ['ਇਹ ਕਦੋਂ ਹੈ?', 'PUNJABI'],
    ['இது எப்போது?', 'TAMIL'],
    ['ఇది ఎప్పుడు?', 'TELUGU'],
    ['یہ کب ہے؟', 'URDU'],
  ])('reads %j as %s', (text, language) => {
    expect(languageOf(text)).toBe(language);
  });

  it.each(['', '   ', '👍🔥', '12:30', 'Hi', 'ok thanks', 'Price?', '¿Cuánto cuesta?', 'https://duncit.com/what/is/the/hai/kya'])('does not guess from %j', (text) => {
    expect(languageOf(text)).toBeNull();
  });

  it('keeps an English message English when a name in it is in another script', () => {
    expect(languageOf('What is the plan for this weekend, and how much is it for रा')).toBe('ENGLISH');
  });
});

describe('detectLanguage', () => {
  it('goes by the latest message that says, not by one that could be anything', () => {
    expect(detectLanguage(['What is the price of this?', 'Accha theek hai', 'ok', '👍'])).toBe('HINGLISH');
    expect(detectLanguage(['Kitne ka hai?', 'Sorry, how much is it for two of us?'])).toBe('ENGLISH');
  });

  it('is null for a chat with nothing to read', () => {
    expect(detectLanguage([])).toBeNull();
    expect(detectLanguage(['Hi', '', '👍'])).toBeNull();
  });

  it('reads only the latest twelve', () => {
    expect(detectLanguage(['Kitne ka hai?', ...Array.from({ length: 11 }, () => 'ok')])).toBe('HINGLISH');
    expect(detectLanguage(['Kitne ka hai?', ...Array.from({ length: 12 }, () => 'ok')])).toBeNull();
  });
});

describe('writtenIn', () => {
  it('takes the language picked over the one the person writes in', () => {
    expect(writtenIn('ENGLISH', ['Kitne ka hai?'])).toEqual({ language: 'ENGLISH', words: 'English' });
  });

  it('is the person’s own language on AUTO, with the script named', () => {
    expect(writtenIn('AUTO', ['Kitne ka hai?'])).toEqual({ language: 'HINGLISH', words: expect.stringContaining('Hindi in Latin letters') });
    expect(writtenIn('AUTO', ['यह कब है?'])).toEqual({ language: 'HINDI', words: 'Hindi, in the Devanagari script' });
  });

  it('asks for whatever they wrote when AUTO cannot tell', () => {
    expect(writtenIn('AUTO', ['Hola'])).toEqual({ language: null, words: 'the language and script the person wrote in' });
  });

  it('tells the AI every language by its own name', () => {
    const told = SPOKEN_LANGUAGES.map((language) => writtenIn(language, []).words);
    expect(new Set(told).size).toBe(SPOKEN_LANGUAGES.length);
    expect(told.every(Boolean)).toBe(true);
    expect(REPLY_LANGUAGES).toEqual(['AUTO', ...SPOKEN_LANGUAGES]);
  });
});
