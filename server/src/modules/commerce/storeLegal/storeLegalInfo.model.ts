import { Schema, model, type Document } from 'mongoose';
import { darkPatternAuditSchema, type DarkPatternAudit } from '@services/redress/darkPatternAudit';
import { legalEntityFields, type LegalEntity } from '@services/redress/legalEntity';

/** The pet store's own Grievance Officer. Never Duncit's record. */
export interface StoreOfficer {
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
}

export type StoreDarkPatternAudit = DarkPatternAudit;

/**
 * The business behind the PET STORE and its Grievance Officer, as
 * ecomm.duncit.com publishes them. One row, edited in the ecomm portal.
 */
export interface IStoreLegalInfo extends Document, LegalEntity {
  key: string;
  officer: StoreOfficer;
  dark_pattern_audit: StoreDarkPatternAudit;
  updated_by_id: string | null;
  created_at: Date;
  updated_at: Date;
}

const officerText = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });

const storeOfficerSchema = new Schema<StoreOfficer>(
  {
    name: officerText(120),
    designation: officerText(120),
    email: { ...officerText(254), lowercase: true },
    phone: officerText(30),
    address: officerText(500),
  },
  { _id: false }
);

const storeLegalInfoSchema = new Schema<IStoreLegalInfo>(
  {
    key: { type: String, default: 'store', unique: true },
    ...legalEntityFields(),
    officer: { type: storeOfficerSchema, default: () => ({}) },
    dark_pattern_audit: { type: darkPatternAuditSchema, default: () => ({}) },
    updated_by_id: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_legal_info' }
);

export const StoreLegalInfoModel = model<IStoreLegalInfo>('StoreLegalInfo', storeLegalInfoSchema);
