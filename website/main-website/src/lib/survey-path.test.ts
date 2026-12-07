import { describe, expect, it } from 'vitest';
import { SURVEY_AUDIENCE_SLUGS, SURVEY_SHELL, isSurveyArea, surveyAddressFrom, surveyPath } from './survey-path';

describe('the address of an external survey', () => {
  it('names the audience and the code, with or without a trailing slash', () => {
    expect(surveyAddressFrom('/survey/for-venue/Ab12Cd34Ef')).toEqual({ slug: 'venue', code: 'Ab12Cd34Ef' });
    expect(surveyAddressFrom('/survey/for-club-admin/0123456789/')).toEqual({ slug: 'club-admin', code: '0123456789' });
    expect(surveyAddressFrom(surveyPath('everyone', 'ZZZZZZZZZZ'))).toEqual({ slug: 'everyone', code: 'ZZZZZZZZZZ' });
  });

  it('keeps an audience slug it does not know, so the server can send it to the right one', () => {
    expect(surveyAddressFrom('/survey/for-pets/Ab12Cd34Ef')).toEqual({ slug: 'pets', code: 'Ab12Cd34Ef' });
  });

  it('is nothing for an address the API could never have minted', () => {
    const paths = [
      '/survey',
      '/survey/',
      SURVEY_SHELL,
      '/survey/for-venue',
      '/survey/venue/Ab12Cd34Ef',
      '/survey/for-/Ab12Cd34Ef',
      '/survey/for-Venue/Ab12Cd34Ef',
      '/survey/for-venue-/Ab12Cd34Ef',
      '/survey/for-venue/Ab12Cd34E',
      '/survey/for-venue/Ab12Cd34Ef1',
      '/survey/for-venue/Ab12Cd34E!',
      '/survey/for-venue/Ab12Cd34Ef/more',
      '/watch/for-venue/Ab12Cd34Ef',
    ];
    for (const path of paths) expect([path, surveyAddressFrom(path)]).toEqual([path, null]);
  });

  it('claims everything under /survey and nothing else', () => {
    expect([isSurveyArea('/survey'), isSurveyArea('/survey/'), isSurveyArea(SURVEY_SHELL), isSurveyArea('/survey/anything/at/all')]).toEqual([true, true, true, true]);
    expect([isSurveyArea('/'), isSurveyArea('/surveys'), isSurveyArea('/blog/survey'), isSurveyArea('/surveyx/a')]).toEqual([false, false, false, false]);
  });

  it('reads every audience slug the API puts in a link', () => {
    for (const slug of SURVEY_AUDIENCE_SLUGS) expect(surveyAddressFrom(surveyPath(slug, 'Ab12Cd34Ef'))?.slug).toBe(slug);
  });
});
