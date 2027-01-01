import { Schema, model, type Document } from 'mongoose';
import { legalEntityFields, type LegalEntity } from '@services/redress/legalEntity';

/** The pet store's own Grievance Officer. Never Duncit's record. */
export interface StoreOfficer {
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
}

/** The store's last yearly self-audit for dark patterns, and who signed it. Blank until one is done. */
export interface StoreDarkPatternAudit {
  /** The day it was done, as yyyy-MM-dd. */
  audited_on: string;
  certified_by: string;
}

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

const darkPatternAuditSchema = new Schema<StoreDarkPatternAudit>(
  {
    audited_on: { type: String, default: '', maxlength: 10 },
    certified_by: officerText(120),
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
