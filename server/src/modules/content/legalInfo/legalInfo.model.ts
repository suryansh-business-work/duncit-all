import { Schema, model, type Document } from 'mongoose';
import { legalEntityFields, type LegalEntity } from '@services/redress/legalEntity';

/**
 * The company behind DUNCIT, as duncit.com and the apps publish it. One row.
 * The pet store publishes its own from commerce/storeLegal.
 */
export interface ILegalInfo extends Document, LegalEntity {
  key: string;
  updated_by_id: string | null;
  created_at: Date;
  updated_at: Date;
}

const legalInfoSchema = new Schema<ILegalInfo>(
  {
    key: { type: String, default: 'default', unique: true },
    ...legalEntityFields(),
    updated_by_id: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'legal_info' }
);

export const LegalInfoModel = model<ILegalInfo>('LegalInfo', legalInfoSchema);
