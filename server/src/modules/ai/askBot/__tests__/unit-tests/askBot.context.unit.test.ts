jest.mock('@modules/survey/onboardingQuestion.service', () => ({
  onboardingQuestionService: { knowledge: jest.fn() },
}));
jest.mock('../../askBot.catalog', () => ({ navigationMap: jest.fn(() => 'admin | /pods | Pods') }));

import { onboardingQuestionService } from '@modules/survey/onboardingQuestion.service';
import type { KnowledgeEntry } from '@modules/survey/onboardingQuestion.service';
import { BOT_BY_KEY } from '../../askBot.bots';
import { botVariables, onboardingKnowledgeText } from '../../askBot.context';

const knowledge = onboardingQuestionService.knowledge as jest.Mock;

const botOf = (key: string) => {
  const bot = BOT_BY_KEY.get(key);
  if (!bot) throw new Error(`no ${key} bot`);
  return bot;
};

const entry = (over: Partial<KnowledgeEntry>): KnowledgeEntry => ({
  kind: 'GENERAL',
  question: 'Question',
  answer: 'Answer',
  tags: [],
  ...over,
});

const commission = entry({ kind: 'VENUE', question: 'What commission does Duncit take?', answer: 'Ten percent.', tags: ['money'] });
const timing = entry({ question: 'How long does onboarding take?', answer: 'About a week.' });
const payout = entry({ kind: 'HOST', question: 'When are hosts paid?', answer: 'The commission is settled after the pod.' });

describe('onboardingKnowledgeText', () => {
  it('says NONE when nothing has been written', () => {
    expect(onboardingKnowledgeText([], 'anything')).toBe('NONE');
  });

  it('includes every entry, in order, with its kind and tags, when they all fit', () => {
    const text = onboardingKnowledgeText([commission, timing], 'commission');

    expect(text).toBe(
      '[VENUE] Q: What commission does Duncit take?\nA: Ten percent.\nTags: money\n\n' +
        '[GENERAL] Q: How long does onboarding take?\nA: About a week.'
    );
  });

  it('puts a match in the question or a tag ahead of one only in the answer when over budget', () => {
    // Budget for exactly two entries: the timing entry has no match and is dropped.
    const sizes = [payout, commission].map((e) => onboardingKnowledgeText([e], '').length + 2);
    const text = onboardingKnowledgeText([timing, payout, commission], 'commission money', sizes[0] + sizes[1]);

    expect(text.indexOf('[VENUE]')).toBeLessThan(text.indexOf('[HOST]'));
    expect(text).not.toContain('[GENERAL]');
  });

  it('keeps the table order between entries that score the same', () => {
    const one = onboardingKnowledgeText([timing], '').length + 2;
    const text = onboardingKnowledgeText([timing, commission, payout], 'zzz', one);

    expect(text).toContain('[GENERAL]');
    expect(text).not.toContain('[VENUE]');
  });

  it('ignores short words and says NONE when no single entry fits the budget', () => {
    expect(onboardingKnowledgeText([commission, timing], 'is a ka', 10)).toBe('NONE');
  });
});

describe('botVariables', () => {
  it('fills the onboarding bot with its knowledge, matched to the question', async () => {
    knowledge.mockResolvedValue([commission]);

    const vars = await botVariables(botOf('onboarding'), 'commission');

    expect(vars).toEqual({ knowledge: expect.stringContaining('What commission does Duncit take?') });
  });

  it('fills the navigation bot with the navigation map and reads no onboarding knowledge', async () => {
    const vars = await botVariables(botOf('navigation'), 'where are pods');

    expect(vars).toEqual({ navigation_map: 'admin | /pods | Pods' });
    expect(knowledge).not.toHaveBeenCalled();
  });
});
