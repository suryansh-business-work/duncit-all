import { logs } from '@observability/log';
import { cleanLegalEntity, legalEntityOut, type LegalEntityInput } from '@services/redress/legalEntity';
import { LegalInfoModel } from './legalInfo.model';

export const legalInfoService = {
  /** The company as published. Every field is blank until Legal fills it in. */
  async get() {
    return legalEntityOut(await LegalInfoModel.findOne({ key: 'default' }).lean());
  },

  async save(input: LegalEntityInput, actorId: string) {
    const next = cleanLegalEntity(input);
    const before = await this.get();
    await LegalInfoModel.updateOne({ key: 'default' }, { $set: { ...next, updated_by_id: actorId } }, { upsert: true });
    logs.server.info('legal-info', 'save', { actorId, before, after: next });
    return this.get();
  },
};
