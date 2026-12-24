/** The minutes of meeting and its pointer parts: what is in them, and how each channel draws them without letting a word act as markup. */
import { Types } from 'mongoose';
import { MOM_SECTIONS } from '../../notetaker.constants';
import { blockOf, buildMom, momHtml, momSlack, momWhatsappBody, momWhatsappParams, MOM_TITLES } from '../../notetaker.mom';
import type { LeanNotetakerMeeting, NotetakerNotes } from '../../notetaker.model';

const NOTES: NotetakerNotes = {
  summary: 'They will pay <monthly> & start soon.',
  decisions: ['Start in January'],
  action_items: [{ text: 'Send the contract', owner: 'Ravi', due: 'Friday', done: false }],
  blockers: ['Legal review'],
  requirements: [],
  objections: [],
  commitments: [],
  follow_ups: ['Call on Monday'],
  completed_work: [],
  outputs: [],
};

const meeting = (over: Partial<LeanNotetakerMeeting> = {}): LeanNotetakerMeeting =>
  ({
    _id: new Types.ObjectId(),
    title: 'Pitch <call>',
    owner_name: 'Ravi',
    started_at: new Date('2026-12-24T10:00:00Z'),
    scheduled_at: null,
    created_at: new Date('2026-12-24T09:00:00Z'),
    duration_seconds: 2520,
    participants: 4,
    link: { kind: 'CRM_LEAD', entity_type: 'VENUE', entity_id: 'lead-1', label: 'The Brew Room' },
    ...over,
  }) as unknown as LeanNotetakerMeeting;

describe('blockOf', () => {
  it('draws the summary as a paragraph and lists as items, and nothing for an empty part', () => {
    expect(blockOf('summary', NOTES)).toEqual({ title: 'Summary', paragraph: NOTES.summary, items: [] });
    expect(blockOf('action_items', NOTES)).toEqual({ title: 'Action items', paragraph: '', items: ['Send the contract · owner: Ravi · due: Friday'] });
    expect(blockOf('blockers', NOTES)?.items).toEqual(['Legal review']);
    expect(blockOf('requirements', NOTES)).toBeNull();
    expect(blockOf('summary', { ...NOTES, summary: '' })).toBeNull();
  });

  it('has a title for every section the console can pick', () => {
    for (const section of MOM_SECTIONS) expect(MOM_TITLES[section]).toEqual(expect.any(String));
  });
});

describe('buildMom', () => {
  it('builds the full minutes from the console’s sections, in the usual order, leaving out empty ones', () => {
    const doc = buildMom(meeting(), NOTES, 'MOM', ['follow_ups', 'summary', 'decisions', 'requirements'], 'https://ai.example/notetaker/1');
    expect(doc?.subject).toBe('Minutes of meeting: Pitch <call>');
    expect(doc?.blocks.map((b) => b.title)).toEqual(['Summary', 'Decisions', 'Follow-ups']);
    expect(doc?.link).toBe('https://ai.example/notetaker/1');
  });

  it('writes the header: title, when and how long, owner and people, linked record', () => {
    const doc = buildMom(meeting(), NOTES, 'MOM', ['summary'], '');
    expect(doc?.header[0]).toBe('Pitch <call>');
    expect(doc?.header[1]).toContain('42 min');
    expect(doc?.header[2]).toBe('Owner: Ravi · 4 in the call');
    expect(doc?.header[3]).toBe('Linked to: The Brew Room');
  });

  it('copes with a meeting that has no length, people, owner, start or link', () => {
    const bare = meeting({ started_at: null, duration_seconds: null, participants: null, owner_name: '', link: null });
    const doc = buildMom(bare, NOTES, 'SUMMARY', [], '');
    expect(doc?.header).toHaveLength(3);
    expect(doc?.header[2]).toBe('Owner: -');
    expect(buildMom(meeting({ duration_seconds: 7500, link: { kind: 'CRM_LEAD', entity_type: 'VENUE', entity_id: 'lead-9', label: '' } }), NOTES, 'SUMMARY', [], '')?.header.join('|')).toContain('2 h 5 min');
    expect(buildMom(meeting({ duration_seconds: 7500, link: { kind: 'CRM_LEAD', entity_type: 'VENUE', entity_id: 'lead-9', label: '' } }), NOTES, 'SUMMARY', [], '')?.header.at(-1)).toBe('Linked to: lead-9');
  });

  it('sends one pointer on its own, whatever the console’s sections are', () => {
    expect(buildMom(meeting(), NOTES, 'SUMMARY', ['decisions'], '')?.blocks.map((b) => b.title)).toEqual(['Summary']);
    expect(buildMom(meeting(), NOTES, 'ACTION_ITEMS', [], '')?.subject).toBe('Action items: Pitch <call>');
    expect(buildMom(meeting(), NOTES, 'DECISIONS', [], '')?.blocks[0].items).toEqual(['Start in January']);
    expect(buildMom(meeting(), NOTES, 'FOLLOW_UPS', [], '')?.blocks[0].items).toEqual(['Call on Monday']);
  });

  it('returns nothing when the part is empty, so an empty message is never sent', () => {
    expect(buildMom(meeting(), { ...NOTES, decisions: [] }, 'DECISIONS', [], '')).toBeNull();
    expect(buildMom(meeting(), { ...NOTES, summary: '', action_items: [], decisions: [], blockers: [], follow_ups: [] }, 'MOM', [...MOM_SECTIONS], '')).toBeNull();
  });
});

describe('drawing a message', () => {
  const doc = () => buildMom(meeting(), NOTES, 'MOM', [...MOM_SECTIONS], 'https://ai.example/notetaker/1?a=1&b="2"');

  it('escapes every word of an email, the title and the link included', () => {
    const html = momHtml(doc()!);
    expect(html).toContain('<h2>Pitch &lt;call&gt;</h2>');
    expect(html).toContain('They will pay &lt;monthly&gt; &amp; start soon.');
    expect(html).toContain('<li>Send the contract · owner: Ravi · due: Friday</li>');
    expect(html).toContain('href="https://ai.example/notetaker/1?a=1&amp;b=&quot;2&quot;"');
    expect(html).not.toContain('<monthly>');
  });

  it('leaves out the link line when the console’s address is not known', () => {
    expect(momHtml({ ...doc()!, link: '' })).not.toContain('Open the meeting');
    expect(momSlack({ ...doc()!, link: '' })).not.toContain('Open the meeting');
  });

  it('escapes Slack’s reserved characters and draws bold headings, bullets and a link', () => {
    const text = momSlack(doc()!);
    expect(text).toContain('*Pitch &lt;call&gt;*');
    expect(text).toContain('They will pay &lt;monthly&gt; &amp; start soon.');
    expect(text).toContain('• Send the contract · owner: Ravi · due: Friday');
    expect(text).toContain('|Open the meeting>');
  });

  it('flattens a WhatsApp message to one line with no break, tab or double space', () => {
    const body = momWhatsappBody(buildMom(meeting(), { ...NOTES, summary: 'Line one\n\nline\ttwo   end' }, 'MOM', ['summary', 'blockers'], '')!);
    expect(body).toBe('Summary: Line one line two end | Blockers: Legal review');
    expect(body).not.toMatch(/[\n\t]| {2}/);
  });

  it('cuts a long WhatsApp body at the limit with an ellipsis', () => {
    const long = buildMom(meeting(), { ...NOTES, summary: 'word '.repeat(400) }, 'SUMMARY', [], '')!;
    const body = momWhatsappBody(long);
    expect(body.length).toBeLessThanOrEqual(900);
    expect(body.length).toBeGreaterThan(890);
    expect(body.endsWith('…')).toBe(true);
  });

  it('fills as many template variables as the template has: the meeting, the notes, the link', () => {
    const full = doc()!;
    expect(momWhatsappParams(full, 1)).toHaveLength(1);
    expect(momWhatsappParams(full, 2)).toEqual(['Pitch <call>', momWhatsappBody(full)]);
    expect(momWhatsappParams(full, 3)[2]).toBe(full.link);
    expect(momWhatsappParams(full, 9)).toHaveLength(3);
    expect(momWhatsappParams(full, 0)).toHaveLength(1);
  });

  it('puts the date line in the third variable when there is no link', () => {
    const noLink = { ...doc()!, link: '' };
    expect(momWhatsappParams(noLink, 3)[2]).toBe(noLink.header[1].replaceAll(/\s+/g, ' '));
  });
});
