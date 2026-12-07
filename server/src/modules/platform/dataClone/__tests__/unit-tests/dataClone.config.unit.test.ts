import { model } from 'mongoose';
import { IntelGmailAccountModel } from '@modules/ai/intel/connectors/gmail/gmailAccount.model';
import { SocialAccountModel } from '@modules/crm/marketing/social/social.model';
import '@modules/crm/marketing/social/social.connect.pending';
import { AisensyAccountModel } from '@modules/platform/aisensy/aisensy.accounts.model';
import { GoogleDriveAccountModel } from '@modules/platform/googleDrive/googleDriveAccount.model';
import { OpenWaSettingsModel } from '@modules/platform/openwa/openwa.model';
import { EXCLUDED_COLLECTIONS } from '../../dataClone.config';

/**
 * The production → staging clone never copies values sealed with production's SOCIAL_TOKEN_KEY:
 * staging cannot open them ("the stored social token could not be opened"), and each is a login
 * to a real production account. Names come from the models, so a renamed collection fails here.
 */
describe('EXCLUDED_COLLECTIONS', () => {
  it('leaves out every collection that stores sealed credentials', () => {
    const sealed = [
      SocialAccountModel,
      model('SocialPendingConnect'),
      AisensyAccountModel,
      GoogleDriveAccountModel,
      IntelGmailAccountModel,
      OpenWaSettingsModel,
    ].map((m) => m.collection.name);
    expect(sealed).toEqual(['socialaccounts', 'socialpendingconnects', 'aisensy_accounts', 'google_drive_accounts', 'intel_gmail_accounts', 'openwasettings']);
    expect(EXCLUDED_COLLECTIONS).toEqual(expect.arrayContaining(sealed));
  });

  it('names each collection once', () => {
    expect(new Set(EXCLUDED_COLLECTIONS).size).toBe(EXCLUDED_COLLECTIONS.length);
  });
});
