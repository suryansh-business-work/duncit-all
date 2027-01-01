import { describe, expect, it } from 'vitest';
import { askDuncitSuggestionCard } from '../src/ask-duncit-cards';

describe('askDuncitSuggestionCard', () => {
  it('gives a shipped question its picture and its line', () => {
    expect(askDuncitSuggestionCard({ label_key: 'askDuncit.suggestions.findPodsNearMe' })).toEqual({
      icon: 'near',
      hintKey: 'askDuncit.suggestionHints.findPodsNearMe',
    });
  });

  it('draws a question an admin wrote as a chat, with no line', () => {
    const own = { icon: 'chat', hintKey: null };
    expect(askDuncitSuggestionCard({ label_key: null })).toEqual(own);
    expect(askDuncitSuggestionCard({})).toEqual(own);
    expect(askDuncitSuggestionCard({ label_key: 'askDuncit.suggestions.unknown' })).toEqual(own);
  });
});
