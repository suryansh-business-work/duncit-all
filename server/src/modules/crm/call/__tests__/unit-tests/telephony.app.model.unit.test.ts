/** A Vobiz application row starts unsynced, records on, AI streaming off, and needs its entry, purpose and name. */
import { Types } from 'mongoose';
import { TelephonyAppModel } from '../../telephony/telephonyApp.model';

describe('TelephonyAppModel', () => {
  it('fills safe defaults for a new application', () => {
    const app = new TelephonyAppModel({ env_entry_id: new Types.ObjectId(), purpose: 'crm_calls', name: 'duncit-production' });
    expect(app.validateSync()).toBeUndefined();
    expect(app.toObject()).toMatchObject({
      provider: 'VOBIZ',
      remote_app_id: null,
      answer: { method: 'POST', override_url: '' },
      hangup: { method: 'POST', override_url: '' },
      fallback: { method: 'POST', override_url: '' },
      public_uri: false,
      default_endpoint_app: false,
      attached_numbers: [],
      recording: { enabled: true, file_format: 'mp3' },
      stream: { enabled: false, content_type: 'audio/x-mulaw;rate=8000', keep_call_alive: true },
      sync: { status: 'never_synced', last_synced_at: null },
    });
  });

  it('refuses an unknown purpose, a bad method, and a missing name or entry', () => {
    const errors = new TelephonyAppModel({ purpose: 'campaigns', answer: { method: 'PUT' } }).validateSync()?.errors ?? {};
    expect(Object.keys(errors).sort()).toEqual(['answer.method', 'env_entry_id', 'name', 'purpose']);
  });
});
