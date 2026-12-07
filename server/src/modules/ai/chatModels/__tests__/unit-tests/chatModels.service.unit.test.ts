import { openAiModelService } from '@modules/ai/openaiModels/openaiModels.service';
import { claudeCatalogue } from '../../chatModels.anthropic';
import { chatModelService } from '../../chatModels.service';

/** The picker's list, and the same list checking a pick on the server. */

jest.mock('../../chatModels.anthropic', () => ({ claudeCatalogue: jest.fn() }));
jest.mock('@modules/ai/openaiModels/openaiModels.service', () => ({ openAiModelService: { options: jest.fn() } }));
jest.mock('@services/anthropic/anthropic.client', () => ({ isClaudeModel: (model: string) => model.startsWith('claude-') }));

const mockClaude = jest.mocked(claudeCatalogue);
const mockOpenAi = jest.mocked(openAiModelService.options);

beforeEach(() => {
  mockClaude.mockResolvedValue({
    configured: true,
    default_model: 'claude-opus-5-5',
    models: [{ id: 'claude-opus-5-5', label: 'Claude Opus 5.5', efforts: ['low', 'high'], default_effort: '' }],
    error: '',
  });
  mockOpenAi.mockResolvedValue({
    default_model: 'gpt-5.5',
    options: [{ id: 'gpt-5.5', efforts: ['minimal', 'medium'], default_effort: 'medium' }],
  } as never);
});

describe('chatModelService.providers', () => {
  it('lists Anthropic first, then the switched-on OpenAI models of the kind asked for', async () => {
    await expect(chatModelService.providers('VISION' as never)).resolves.toEqual([
      {
        provider: 'ANTHROPIC',
        label: 'Anthropic',
        configured: true,
        default_model: 'claude-opus-5-5',
        models: [{ id: 'claude-opus-5-5', label: 'Claude Opus 5.5', efforts: ['low', 'high'], default_effort: '' }],
        error: '',
      },
      {
        provider: 'OPENAI',
        label: 'OpenAI',
        configured: true,
        default_model: 'gpt-5.5',
        models: [{ id: 'gpt-5.5', label: 'gpt-5.5', efforts: ['minimal', 'medium'], default_effort: 'medium' }],
        error: '',
      },
    ]);
    expect(mockOpenAi).toHaveBeenCalledWith('VISION');
  });

  it('reads chat models when no kind is given', async () => {
    await chatModelService.providers();
    expect(mockOpenAi).toHaveBeenCalledWith('CHAT');
  });
});

describe('chatModelService.checked', () => {
  it('keeps an empty pick empty, so the feature and model keep their own', async () => {
    await expect(chatModelService.checked({})).resolves.toEqual({ model: '', effort: '' });
    await expect(chatModelService.checked({ model: '  ', effort: null })).resolves.toEqual({ model: '', effort: '' });
    expect(mockClaude).not.toHaveBeenCalled();
    expect(mockOpenAi).not.toHaveBeenCalled();
  });

  it('refuses an effort without a model', async () => {
    await expect(chatModelService.checked({ effort: 'high' })).rejects.toMatchObject({
      message: 'Pick a model before an effort.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });

  it('accepts a Claude model and effort Anthropic offers, trimmed', async () => {
    await expect(chatModelService.checked({ model: ' claude-opus-5-5 ', effort: ' high ' })).resolves.toEqual({ model: 'claude-opus-5-5', effort: 'high' });
    expect(mockOpenAi).not.toHaveBeenCalled();
  });

  it('checks an OpenAI model against the kind asked for, and takes it without an effort', async () => {
    await expect(chatModelService.checked({ model: 'gpt-5.5' }, 'VISION' as never)).resolves.toEqual({ model: 'gpt-5.5', effort: '' });
    expect(mockOpenAi).toHaveBeenCalledWith('VISION');
    expect(mockClaude).not.toHaveBeenCalled();
  });

  it('refuses a model the provider does not offer', async () => {
    await expect(chatModelService.checked({ model: 'claude-made-up' })).rejects.toMatchObject({
      message: 'claude-made-up is not a model Anthropic offers here.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(chatModelService.checked({ model: 'gpt-4o' })).rejects.toThrow('gpt-4o is not a model OpenAI offers here.');
  });

  it('refuses an effort the model does not take', async () => {
    await expect(chatModelService.checked({ model: 'claude-opus-5-5', effort: 'max' })).rejects.toMatchObject({
      message: 'claude-opus-5-5 does not take the effort "max".',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });
});
