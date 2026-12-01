import { describe, expect, it } from 'vitest';
import { makeCrmAppChannelsSchema, toCrmAppChannelsForm } from '../src/schemas';

const t = (key: string) => key;
const schema = makeCrmAppChannelsSchema(t, ['C-CRM', 'C-QA']);

describe('makeCrmAppChannelsSchema', () => {
  it('takes a channel the bot can see, trimmed, or empty for the fallback', () => {
    expect(schema.parse({ production_channel: ' C-CRM ', staging_channel: '' })).toEqual({
      production_channel: 'C-CRM',
      staging_channel: '',
    });
  });

  it('refuses a channel that is not in the list, on the field that has it', () => {
    const result = schema.safeParse({ production_channel: 'C-QA', staging_channel: 'C-TYPO' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ['staging_channel', 'crm.downloadApp.settings.channelUnknown'],
    ]);
  });

  it('takes no channel at all when the bot sees none', () => {
    const none = makeCrmAppChannelsSchema(t, []);
    expect(none.safeParse({ production_channel: '', staging_channel: '' }).success).toBe(true);
    expect(none.safeParse({ production_channel: 'C-CRM', staging_channel: '' }).success).toBe(false);
  });
});

describe('toCrmAppChannelsForm', () => {
  it('opens on the stored channels, empty where none is set', () => {
    expect(toCrmAppChannelsForm({ production_channel: 'C-CRM', staging_channel: null })).toEqual({
      production_channel: 'C-CRM',
      staging_channel: '',
    });
    expect(toCrmAppChannelsForm({})).toEqual({ production_channel: '', staging_channel: '' });
  });
});
