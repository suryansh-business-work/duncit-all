import Anthropic from '@anthropic-ai/sdk';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { claudeCatalogue, effortsOf, resetClaudeCatalogue } from '../../chatModels.anthropic';

/** Anthropic's live model list, with the efforts each model marks supported, read at most every ten minutes. */

const mockList = jest.fn();
jest.mock('@anthropic-ai/sdk', () => ({ __esModule: true, default: jest.fn(() => ({ models: { list: mockList } })) }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@services/anthropic/anthropic.client', () => ({ claudeDefaultModel: jest.fn(async () => 'claude-opus-5-5') }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

const mockKey = jest.mocked(getRuntimeEnvValue);
const mockClient = jest.mocked(Anthropic);

async function* pages(models: unknown[]) {
  for (const model of models) yield model;
}

const supported = { supported: true };
const opus = {
  id: 'claude-opus-5-5',
  display_name: 'Claude Opus 5.5',
  capabilities: { effort: { supported: true, low: supported, medium: supported, high: supported, xhigh: { supported: false }, max: supported } },
};
const haiku = { id: 'claude-haiku-5-5', display_name: '', capabilities: { effort: { supported: false } } };

beforeEach(() => {
  resetClaudeCatalogue();
  mockKey.mockResolvedValue('sk-ant-1');
  mockList.mockImplementation(() => pages([opus, haiku]));
});

describe('effortsOf', () => {
  it('lists the supported efforts in ladder order', () => {
    expect(effortsOf(opus.capabilities)).toEqual(['low', 'medium', 'high', 'max']);
  });

  it('gives none when effort is unsupported, missing, or not an object per level', () => {
    expect(effortsOf(haiku.capabilities)).toEqual([]);
    expect(effortsOf({})).toEqual([]);
    expect(effortsOf(null)).toEqual([]);
    expect(effortsOf(undefined)).toEqual([]);
    expect(effortsOf({ effort: { low: true, high: { supported: true } } })).toEqual(['high']);
  });
});

describe('claudeCatalogue', () => {
  it('reads every model with its name and efforts, falling back to the id for a blank name', async () => {
    await expect(claudeCatalogue()).resolves.toEqual({
      configured: true,
      default_model: 'claude-opus-5-5',
      error: '',
      models: [
        { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', efforts: ['low', 'medium', 'high', 'max'], default_effort: '' },
        { id: 'claude-haiku-5-5', label: 'claude-haiku-5-5', efforts: [], default_effort: '' },
      ],
    });
    expect(mockClient).toHaveBeenCalledWith({ apiKey: 'sk-ant-1', maxRetries: 1 });
    expect(mockList).toHaveBeenCalledWith({ limit: 100 });
  });

  it('says it is not set up, without asking Anthropic, when there is no key', async () => {
    mockKey.mockResolvedValue('  ');
    await expect(claudeCatalogue()).resolves.toEqual({ configured: false, default_model: 'claude-opus-5-5', models: [], error: '' });
    expect(mockList).not.toHaveBeenCalled();
  });

  it('answers from memory for ten minutes, then reads again', async () => {
    const start = 1_000_000;
    await claudeCatalogue(start);
    await claudeCatalogue(start + 9 * 60_000);
    expect(mockList).toHaveBeenCalledTimes(1);
    await claudeCatalogue(start + 10 * 60_000);
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  it('reads again at once when the key changes', async () => {
    await claudeCatalogue(5);
    mockKey.mockResolvedValue('sk-ant-2');
    await claudeCatalogue(6);
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  it('reports a failed read, logs it, and does not remember it', async () => {
    mockList.mockImplementationOnce(() => {
      throw new Error('401 invalid x-api-key');
    });
    await expect(claudeCatalogue(10)).resolves.toEqual({
      configured: true,
      default_model: 'claude-opus-5-5',
      models: [],
      error: "Anthropic's model list could not be read (401 invalid x-api-key)",
    });
    expect(logs.server.warn).toHaveBeenCalledWith('chatModels', 'anthropic', { error: expect.any(Error) });
    await expect(claudeCatalogue(11)).resolves.toEqual(expect.objectContaining({ error: '', models: expect.arrayContaining([expect.anything()]) }));
  });

  it('names a failure that is not an Error, cut to a readable length', async () => {
    mockList.mockImplementationOnce(() => {
      throw 'x'.repeat(300);
    });
    const { error } = await claudeCatalogue();
    expect(error).toBe(`Anthropic's model list could not be read (${'x'.repeat(200)})`);
  });
});
