import { logs } from '@observability/log';
import { cleanLegalEntity, legalEntityOut, type LegalEntity, type LegalEntityInput } from '@services/redress/legalEntity';
import { cleanOfficer, type OfficerInput } from '@services/redress/redress.intake';
import { cleanDarkPatternAudit, darkPatternAuditOut, type DarkPatternAuditInput } from './storeDarkPatternAudit';
import { StoreLegalInfoModel, type StoreDarkPatternAudit, type StoreOfficer } from './storeLegalInfo.model';

const officerOut = (officer: Partial<StoreOfficer> | null | undefined): StoreOfficer => ({
  name: officer?.name ?? '',
  designation: officer?.designation ?? '',
  email: officer?.email ?? '',
  phone: officer?.phone ?? '',
  address: officer?.address ?? '',
});

const KEY = { key: 'store' };

export const storeLegalInfoService = {
  /** The store's business and officer as published; blank until the store fills them in. */
  async get() {
    const doc = await StoreLegalInfoModel.findOne(KEY).lean();
    return { ...legalEntityOut(doc), officer: officerOut(doc?.officer), dark_pattern_audit: darkPatternAuditOut(doc?.dark_pattern_audit) };
  },

  async save(input: LegalEntityInput, actorId: string) {
    return this.write('save', cleanLegalEntity(input), actorId);
  },

  async saveOfficer(input: OfficerInput, actorId: string) {
    return this.write('saveOfficer', { officer: cleanOfficer(input) }, actorId);
  },

  async saveDarkPatternAudit(input: DarkPatternAuditInput, actorId: string) {
    return this.write('saveDarkPatternAudit', { dark_pattern_audit: cleanDarkPatternAudit(input) }, actorId);
  },

  async write(
    operation: string,
    next: Partial<LegalEntity> & { officer?: StoreOfficer; dark_pattern_audit?: StoreDarkPatternAudit },
    actorId: string
  ) {
    const before = await this.get();
    await StoreLegalInfoModel.updateOne(KEY, { $set: { ...next, updated_by_id: actorId } }, { upsert: true });
    logs.server.info('store-legal-info', operation, { actorId, before, after: next });
    return this.get();
  },
};
