import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { UPDATE_CLICKSTREAM_CONFIG } from '../../../src/pages/clickstream/configuration/queries';
import { LIMIT_SPECS } from '../../../src/pages/clickstream/configuration/setting-specs';
import SettingsGroupCard from '../../../src/pages/clickstream/configuration/SettingsGroupCard';
import { byTestId, click, waitUntil } from '../../dom';
import { clickstreamConfig, configMock } from '../../mocks/clickstream-config';
import { copy, gqlError, mountWith, typeText } from '../../mocks/clickstream';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

const config = clickstreamConfig() as never;
const card = (canManage = true) => <SettingsGroupCard config={config} part="limits" specs={LIMIT_SPECS} title="Limits" canManage={canManage} />;
const update = (result: MockedResponse['result']): MockedResponse => ({
  request: { query: UPDATE_CLICKSTREAM_CONFIG, variables: { input: { limits: { batch_size: 30 }, expected_version: 7, reason: 'bigger batches' } } },
  result,
});

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(notifyError).mockClear();
});

async function changeBatchSize(value: string) {
  await typeText(byTestId('clickstream-limits-form-batch_size'), value);
  await typeText(byTestId('clickstream-limits-form-reason'), 'bigger batches');
  await click(byTestId('clickstream-limits-form-save'));
}

describe('a configuration settings group', () => {
  it('sends only what changed, with the version it was read at', async () => {
    await mountWith(card(), [configMock(), update({ data: { updateClickstreamConfig: clickstreamConfig({ version: 8 }) } })]);
    await changeBatchSize('30');
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledWith(copy('analytics.clickstream.state.saved')));
  });

  it('says to reload when a newer configuration was saved in between', async () => {
    await mountWith(card(), [configMock(), update({ errors: [gqlError('Version 8 was saved meanwhile.', 'CONFLICT')] })]);
    await changeBatchSize('30');
    await waitUntil(() => expect(notifyError).toHaveBeenCalledWith(copy('analytics.clickstream.config.conflict')));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('refuses a value outside the server’s bounds before sending anything', async () => {
    await mountWith(card(), [configMock()]);
    await changeBatchSize('51');
    await waitUntil(() => expect(document.body.textContent).toContain(copy('analytics.clickstream.settings.range', { min: 1, max: 50 })));
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('cannot be saved by someone who may only read it', async () => {
    await mountWith(card(false), [configMock()]);
    expect((byTestId('clickstream-limits-form-save') as HTMLButtonElement).disabled).toBe(true);
  });
});
