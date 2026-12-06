import { nameTokens, namesMatch } from '../../verification.nameMatch';

describe('nameTokens', () => {
  it('lower-cases, keeps letters only and drops the titles banks add', () => {
    expect(nameTokens('MR. RAHUL  KUMAR')).toEqual(['rahul', 'kumar']);
    expect(nameTokens('Smt Priya-Sharma')).toEqual(['priya', 'sharma']);
    expect(nameTokens("D'Souza, Anil")).toEqual(['d', 'souza', 'anil']);
  });

  it('folds accented letters to their plain form', () => {
    expect(nameTokens('José Peña')).toEqual(['jose', 'pena']);
  });

  it('returns nothing for a blank or symbol-only name', () => {
    expect(nameTokens('')).toEqual([]);
    expect(nameTokens('  --  ')).toEqual([]);
    expect(nameTokens('Mr')).toEqual([]);
  });
});

describe('namesMatch', () => {
  it('matches the same name in another case, order or with a title', () => {
    expect(namesMatch('Rahul Kumar', 'RAHUL KUMAR')).toBe(true);
    expect(namesMatch('Rahul Kumar', 'KUMAR RAHUL')).toBe(true);
    expect(namesMatch('Rahul Kumar', 'MR RAHUL KUMAR')).toBe(true);
  });

  it('matches when the bank holds a middle name the person left out, or the other way round', () => {
    expect(namesMatch('Rahul Kumar', 'RAHUL PRASAD KUMAR')).toBe(true);
    expect(namesMatch('Rahul Prasad Kumar', 'RAHUL KUMAR')).toBe(true);
  });

  it('lets an initial stand for a word starting with that letter', () => {
    expect(namesMatch('Rahul Kumar', 'R KUMAR')).toBe(true);
    expect(namesMatch('R Kumar', 'RAHUL KUMAR')).toBe(true);
  });

  it('refuses a different person', () => {
    expect(namesMatch('Rahul Kumar', 'PRIYA SHARMA')).toBe(false);
    expect(namesMatch('Rahul Kumar', 'RAHUL SHARMA')).toBe(false);
    expect(namesMatch('Rahul Kumar', 'S KUMAR')).toBe(false);
  });

  it('refuses initials alone — at least one whole word must match', () => {
    expect(namesMatch('R K', 'RAHUL KUMAR')).toBe(false);
  });

  it('refuses when either name is empty', () => {
    expect(namesMatch('', 'RAHUL KUMAR')).toBe(false);
    expect(namesMatch('Rahul Kumar', '')).toBe(false);
  });
});
