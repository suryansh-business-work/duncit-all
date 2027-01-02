import { logs } from '@observability/log';
import { cleanDarkPatternAudit, darkPatternAuditOut, type DarkPatternAuditInput } from '@services/redress/darkPatternAudit';
import { cleanLegalEntity, legalEntityOut, type LegalEntityInput } from '@services/redress/legalEntity';
import { LegalInfoModel } from './legalInfo.model';

export const legalInfoService = {
  /** The company as published. Every field is blank until Legal fills it in. */
  async get() {
    const doc = await LegalInfoModel.findOne({ key: 'default' }).lean();
    return { ...legalEntityOut(doc), dark_pattern_audit: darkPatternAuditOut(doc?.dark_pattern_audit) };
  },

  async save(input: LegalEntityInput, actorId: string) {
    const next = cleanLegalEntity(input);
    const before = await this.get();
    await LegalInfoModel.updateOne({ key: 'default' }, { $set: { ...next, updated_by_id: actorId } }, { upsert: true });
    logs.server.info('legal-info', 'save', { actorId, before, after: next });
    return this.get();
  },

  /** Records this year's dark-pattern self-audit, which is what puts the certificate in the apps. */
  async saveDarkPatternAudit(input: DarkPatternAuditInput, actorId: string) {
    const next = cleanDarkPatternAudit(input);
    const before = (await this.get()).dark_pattern_audit;
    await LegalInfoModel.updateOne(
      { key: 'default' },
      { $set: { dark_pattern_audit: next, updated_by_id: actorId } },
      { upsert: true }
    );
    logs.server.info('legal-info', 'save-dark-pattern-audit', { actorId, before, after: next });
    return this.get();
  },
};
