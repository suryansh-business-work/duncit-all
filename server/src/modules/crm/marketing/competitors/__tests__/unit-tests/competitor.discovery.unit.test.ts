import { linksOf, picksOf, type PickedCompetitor, type SearchHit } from '../../competitor.discovery';

/** The AI's picks, held to results that were really returned, and the addresses that are the company's own. */

const hit = (link: string, title = 'Result', snippet = ''): SearchHit => ({ link, title, snippet });
const HITS = [hit('https://misfits.in/'), hit('https://www.instagram.com/misfits/'), hit('https://news.in/story')];
const picked = (name: string, ...links: string[]): PickedCompetitor => ({ name, city: '', why: '', fit_score: null, hits: links.map((link) => hit(link)) });

describe('a pick', () => {
  it('keeps its words and the results it names, however they are written', () => {
    expect(picksOf([{ name: ' Misfits ', city: 'Delhi', why: 'Same crowd', fit: '87.6', refs: ['R1', '[r2]', 'R 3'] }], HITS, 5)).toEqual([{ name: 'Misfits', city: 'Delhi', why: 'Same crowd', fit_score: 88, hits: HITS }]);
  });

  it('is dropped when it rests on no result, or has no name', () => {
    expect(picksOf([{ name: 'Invented', fit: 90, refs: ['R9', 'R0'] }, { name: 'Invented', fit: 90 }, { name: 'X', refs: ['R1'] }, { refs: ['R1'] }, null, 'Misfits'], HITS, 10)).toEqual([]);
    expect(picksOf('Misfits', HITS, 5)).toEqual([]);
  });

  it('has a fit between 0 and 100, unknown when the AI gave no number', () => {
    const fits = picksOf([140, -5, 0, '85', '62.5', 'high', undefined, null, '', ' ', true, [], Number.NaN].map((fit) => ({ name: 'Misfits', fit, refs: ['R1'] })), HITS, 20).map(({ fit_score }) => fit_score);
    expect(fits).toEqual([100, 0, 0, 85, 63, null, null, null, null, null, null, null, null]);
  });

  it('is one of as many as were asked for', () => {
    expect(picksOf(Array.from({ length: 9 }, (_unused, index) => ({ name: `Company ${index}`, refs: ['R1'] })), HITS, 4)).toHaveLength(4);
  });

  it('is cut to what can be kept', () => {
    const [pick] = picksOf([{ name: 'n'.repeat(200), city: 'c'.repeat(200), why: 'w'.repeat(900), refs: ['R1'] }], HITS, 1);
    expect([pick?.name.length, pick?.city.length, pick?.why.length]).toEqual([80, 60, 400]);
  });
});

describe('the company’s own addresses', () => {
  const links = (name: string, ...hits: string[]) => linksOf(picked(name, ...hits)).map(({ kind, url }) => [kind, url]);

  it('are its accounts and its site, the site once from any of its pages', () => {
    expect(links('Misfits', 'https://misfits.in/about', 'https://misfits.in/pricing', 'https://www.instagram.com/misfits/', 'https://in.linkedin.com/company/misfits')).toEqual([
      ['WEBSITE', 'https://misfits.in/'],
      ['INSTAGRAM', 'https://www.instagram.com/misfits/'],
      ['LINKEDIN', 'https://www.linkedin.com/company/misfits/'],
    ]);
  });

  it('are not an article about it, a post, or an address that cannot be read', () => {
    expect(links('Misfits', 'https://yourstory.com/2026/misfits-raises', 'https://www.instagram.com/p/C1abc/', 'https://timesofindia.com/', 'not an address')).toEqual([]);
  });

  it('know the site by the start of the name, its spaces and marks aside', () => {
    expect(links('Blue Tokai Coffee', 'https://www.bluetokai.com/menu')).toEqual([['WEBSITE', 'https://www.bluetokai.com/']]);
    expect(links('Go-Do', 'https://godo.in/x')).toEqual([['WEBSITE', 'https://godo.in/']]);
  });

  it('are at most six', () => {
    expect(links('Misfits', ...Array.from({ length: 9 }, (_unused, index) => `https://x.com/misfits${index}`))).toHaveLength(6);
  });
});
