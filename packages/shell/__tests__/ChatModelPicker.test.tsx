/**
 * A chat's model picker: provider, then that provider's live models with the
 * default preloaded, then an effort when the model takes one; and the pick
 * remembered on this browser.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatModelPicker } from '../src/ai-models/ChatModelPicker';
import { AI_CHAT_MODEL_PROVIDERS, type ChatProviderOption } from '../src/ai-models/chatModelQueries';
import { DEFAULT_CHAT_MODEL_CHOICE, readChoice, useChatModelChoice, type ChatModelChoice } from '../src/ai-models/useChatModelChoice';

const anthropic = (over: Partial<ChatProviderOption> = {}): ChatProviderOption => ({
  provider: 'ANTHROPIC',
  label: 'Anthropic',
  configured: true,
  default_model: 'claude-opus-5-5',
  error: '',
  models: [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', efforts: ['low', 'high'], default_effort: '' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', efforts: [], default_effort: '' },
  ],
  ...over,
});
const openai = (over: Partial<ChatProviderOption> = {}): ChatProviderOption => ({
  provider: 'OPENAI',
  label: 'OpenAI',
  configured: true,
  default_model: 'gpt-5.5',
  error: '',
  models: [{ id: 'gpt-5.5', label: 'gpt-5.5', efforts: ['medium'], default_effort: 'medium' }],
  ...over,
});

const listed = (providers: ChatProviderOption[], kind = 'CHAT') => ({
  request: { query: AI_CHAT_MODEL_PROVIDERS, variables: { kind } },
  result: { data: { aiChatModelProviders: providers } },
});

/** The picker with its pick held the way a chat holds it. */
function Harness({ start, spy, kind }: Readonly<{ start: ChatModelChoice; spy: (next: ChatModelChoice) => void; kind?: 'CHAT' }>) {
  const [value, setValue] = useState(start);
  return (
    <ChatModelPicker
      value={value}
      kind={kind}
      onChange={(next) => {
        spy(next);
        setValue(next);
      }}
    />
  );
}

const renderPicker = (providers: ChatProviderOption[] | Error, start: ChatModelChoice = DEFAULT_CHAT_MODEL_CHOICE) => {
  const spy = vi.fn();
  const mock = providers instanceof Error ? { request: listed([]).request, error: providers } : listed(providers);
  render(
    <MockedProvider mocks={[mock]}>
      <Harness start={start} spy={spy} />
    </MockedProvider>,
  );
  return spy;
};

const choose = (field: number, option: string) => {
  fireEvent.mouseDown(screen.getAllByRole('combobox')[field]);
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
};

beforeEach(() => globalThis.localStorage.clear());

describe('ChatModelPicker', () => {
  it("preloads the provider's default model once the live list is in", async () => {
    const spy = renderPicker([anthropic(), openai()]);
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: '' }));
    expect(screen.getAllByRole('combobox')[1]).toHaveTextContent('Claude Opus 5.5');
  });

  it('keeps a stored model and effort the provider still offers', async () => {
    const spy = renderPicker([anthropic(), openai()], { provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: 'high' });
    await waitFor(() => expect(screen.getAllByRole('combobox')[1]).toHaveTextContent('Claude Opus 5.5'));
    expect(spy).not.toHaveBeenCalled();
  });

  it('falls back from a model or effort the provider no longer offers', async () => {
    const spy = renderPicker([anthropic(), openai()], { provider: 'ANTHROPIC', model: 'claude-retired', effort: 'max' });
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: '' }));
  });

  it('takes the first model when the default is not among them', async () => {
    const spy = renderPicker([anthropic({ default_model: 'claude-gone' })]);
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: '' }));
  });

  it("switching provider lists that provider's models, with its default picked and no effort", async () => {
    const spy = renderPicker([anthropic(), openai()]);
    await waitFor(() => expect(screen.getAllByRole('combobox')[0]).toHaveTextContent('Anthropic'));
    choose(0, 'OpenAI');
    expect(spy).toHaveBeenLastCalledWith({ provider: 'OPENAI', model: 'gpt-5.5', effort: '' });
    // OpenAI's effort list names what automatic means for this model.
    fireEvent.mouseDown(screen.getAllByRole('combobox')[2]);
    expect(screen.getByRole('listbox')).toHaveTextContent('Medium');
  });

  it('picks another model, clearing the effort, then an effort the model takes', async () => {
    const spy = renderPicker([anthropic()], { provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: 'high' });
    await waitFor(() => expect(screen.getAllByRole('combobox')).toHaveLength(3));
    choose(1, 'Claude Haiku 5.5');
    expect(spy).toHaveBeenLastCalledWith({ provider: 'ANTHROPIC', model: 'claude-haiku-5-5', effort: '' });
    // Haiku takes no effort, so the effort field goes.
    expect(screen.getAllByRole('combobox')).toHaveLength(2);
    choose(1, 'Claude Opus 5.5');
    choose(2, 'Low');
    expect(spy).toHaveBeenLastCalledWith({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: 'low' });
  });

  it.each([
    [[anthropic({ configured: false, models: [] })], 'Anthropic is not set up. Add its API key in the Tech portal.'],
    [[anthropic({ error: 'Anthropic said no', models: [] })], 'The model list could not be loaded: Anthropic said no'],
    [[anthropic({ models: [] })], 'Anthropic offers no models here yet.'],
  ])('says why there is nothing to pick: %#', async (providers, notice) => {
    renderPicker(providers);
    expect(await screen.findByRole('status')).toHaveTextContent(notice);
  });

  it('says the list could not be loaded when the request fails', async () => {
    renderPicker(new Error('Network down'));
    expect(await screen.findByRole('status')).toHaveTextContent('The model list could not be loaded: Network down');
  });
});

describe('readChoice', () => {
  it('reads a stored pick, and the default for anything it does not understand', () => {
    expect(readChoice(JSON.stringify({ provider: 'OPENAI', model: 'gpt-5.5', effort: 'medium' }))).toEqual({ provider: 'OPENAI', model: 'gpt-5.5', effort: 'medium' });
    expect(readChoice(JSON.stringify({ provider: 'OPENAI', model: 5, effort: null }))).toEqual({ provider: 'OPENAI', model: '', effort: '' });
    expect(readChoice(JSON.stringify({ provider: 'GEMINI' }))).toEqual(DEFAULT_CHAT_MODEL_CHOICE);
    expect(readChoice('not json')).toEqual(DEFAULT_CHAT_MODEL_CHOICE);
    expect(readChoice(null)).toEqual(DEFAULT_CHAT_MODEL_CHOICE);
  });
});

describe('useChatModelChoice', () => {
  it('starts on the pick stored under its key, and stores each new pick', () => {
    globalThis.localStorage.setItem('reel.model', JSON.stringify({ provider: 'OPENAI', model: 'gpt-5.5', effort: '' }));
    const { result } = renderHook(() => useChatModelChoice('reel.model'));
    expect(result.current[0]).toEqual({ provider: 'OPENAI', model: 'gpt-5.5', effort: '' });
    act(() => result.current[1]({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: 'high' }));
    expect(result.current[0]).toEqual({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: 'high' });
    expect(JSON.parse(globalThis.localStorage.getItem('reel.model') ?? '')).toEqual({ provider: 'ANTHROPIC', model: 'claude-opus-5-5', effort: 'high' });
  });

  it('still works for the visit when the browser keeps no storage', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useChatModelChoice('reel.model'));
    expect(result.current[0]).toEqual(DEFAULT_CHAT_MODEL_CHOICE);
    act(() => result.current[1]({ provider: 'OPENAI', model: 'gpt-5.5', effort: '' }));
    expect(result.current[0]).toEqual({ provider: 'OPENAI', model: 'gpt-5.5', effort: '' });
    get.mockRestore();
    set.mockRestore();
  });
});
