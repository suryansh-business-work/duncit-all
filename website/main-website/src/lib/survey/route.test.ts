import { describe, expect, it, vi } from 'vitest';
import { SURVEY_SHELL } from '../survey-path';
import { surveyRouteAnswer, type SurveyCard, type SurveyLookup } from './route';

const card: SurveyCard = { path: '/survey/for-venue/Ab12Cd34Ef', title: 'Venue survey', description: 'Tell us about your space', cover_image_url: null };

const context = (lookup: SurveyLookup) => ({
  siteUrl: 'https://duncit.com',
  lookup: vi.fn(lookup),
  branding: async () => ({ name: 'Duncit', logoUrl: 'https://cdn.test/logo.png' }),
});

const blockOf = (answer: Awaited<ReturnType<typeof surveyRouteAnswer>>): string => (typeof answer === 'object' && 'block' in answer ? (answer.block ?? '') : '');

describe('what the server answers for a survey address', () => {
  it('leaves every address outside /survey alone', async () => {
    const ctx = context(async () => card);
    await expect(surveyRouteAnswer('/watch/abc', 'Built', ctx)).resolves.toBe('NONE');
    expect(ctx.lookup).not.toHaveBeenCalled();
  });

  it('is a 404 for anything under /survey that names no survey, the shell included, without asking the API', async () => {
    const ctx = context(async () => card);
    for (const path of ['/survey', SURVEY_SHELL, '/survey/for-venue/short']) await expect(surveyRouteAnswer(path, 'Built', ctx)).resolves.toBe('MISSING');
    expect(ctx.lookup).not.toHaveBeenCalled();
  });

  it('is a 404 once the API says there is no such survey', async () => {
    await expect(surveyRouteAnswer(card.path, 'Built', context(async () => 'MISSING'))).resolves.toBe('MISSING');
  });

  it('serves the page without a card while the API cannot be asked', async () => {
    await expect(surveyRouteAnswer(card.path, 'Built', context(async () => 'UNREACHABLE'))).resolves.toEqual({ shell: SURVEY_SHELL, block: null });
  });

  it('sends a link with another audience to the survey’s own address', async () => {
    const ctx = context(async () => card);
    await expect(surveyRouteAnswer('/survey/for-host/Ab12Cd34Ef', 'Built', ctx)).resolves.toEqual({ redirect: card.path });
    expect(ctx.lookup).toHaveBeenCalledWith('Ab12Cd34Ef');
  });

  it('puts the survey’s own card on the page, never indexed, with or without a trailing slash', async () => {
    const answer = await surveyRouteAnswer(`${card.path}/`, 'Built', context(async () => card));
    expect(answer).toMatchObject({ shell: SURVEY_SHELL });
    const block = blockOf(answer);
    expect(block).toContain('Venue survey');
    expect(block).toContain('Tell us about your space');
    expect(block).toContain('https://duncit.com/survey/for-venue/Ab12Cd34Ef');
    expect(block).toContain('https://cdn.test/logo.png');
    expect(block).toContain('noindex');
    expect(block).not.toContain('summary_large_image');
  });

  it('wears the survey’s cover as a wide card', async () => {
    const block = blockOf(await surveyRouteAnswer(card.path, 'Built', context(async () => ({ ...card, cover_image_url: 'https://cdn.test/cover.jpg' }))));
    expect(block).toContain('https://cdn.test/cover.jpg');
    expect(block).toContain('summary_large_image');
  });

  it('falls back to the built description, and cuts a long one on a whole word', async () => {
    const empty = blockOf(await surveyRouteAnswer(card.path, 'Built description', context(async () => ({ ...card, description: '  ' }))));
    expect(empty).toContain('Built description');
    const long = blockOf(await surveyRouteAnswer(card.path, 'Built', context(async () => ({ ...card, description: `${'word '.repeat(60)}end` }))));
    expect(long).toContain(`${'word '.repeat(31).trim()}…`);
    const unbroken = blockOf(await surveyRouteAnswer(card.path, 'Built', context(async () => ({ ...card, description: 'x'.repeat(200) }))));
    expect(unbroken).toContain(`${'x'.repeat(159)}…`);
  });
});
