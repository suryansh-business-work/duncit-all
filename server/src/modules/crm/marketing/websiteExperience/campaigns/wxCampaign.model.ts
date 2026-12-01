import { Schema, model } from 'mongoose';
import { recordModel, type WxRecord } from '../shared/wx.models';
import { WX_DEVICES, WX_SITES, type CampaignContent, type WxDevice, type WxSite } from '../shared/wx.types';
import type { WxLeadType } from '../shared/wx.fields';

export type WxCampaignDoc = WxRecord<CampaignContent>;

export const WxCampaignModel = recordModel<CampaignContent>('WebsiteCampaign', 'website_campaigns');

export const LEAD_OUTCOMES = ['CREATED', 'DUPLICATE', 'CONTACT', 'FAILED'] as const;
export type LeadOutcome = (typeof LEAD_OUTCOMES)[number];

/** A form somebody sent from a website. Kept even when the CRM refuses it, so no enquiry is lost. */
export interface WxLeadDoc {
  _id: unknown;
  campaign_id: string;
  campaign_name: string;
  component_id: string;
  variant: string;
  site: WxSite;
  path: string;
  device: WxDevice;
  lead_type: WxLeadType;
  name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  organisation: string;
  instagram: string;
  message: string;
  outcome: LeadOutcome;
  crm_lead_type: string;
  crm_lead_id: string;
  failure: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  created_at: Date;
}

const text = { type: String, default: '' } as const;

const leadSchema = new Schema<WxLeadDoc>(
  {
    campaign_id: { type: String, required: true },
    campaign_name: text,
    component_id: { type: String, required: true },
    variant: text,
    site: { type: String, enum: WX_SITES, required: true },
    path: text,
    device: { type: String, enum: WX_DEVICES, required: true },
    lead_type: { type: String, required: true },
    name: text,
    email: text,
    phone: text,
    city: text,
    address: text,
    organisation: text,
    instagram: text,
    message: text,
    outcome: { type: String, enum: LEAD_OUTCOMES, required: true },
    crm_lead_type: text,
    crm_lead_id: text,
    failure: text,
    utm_source: text,
    utm_medium: text,
    utm_campaign: text,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
leadSchema.index({ campaign_id: 1, created_at: -1 });
leadSchema.index({ created_at: -1 });

export const WxLeadModel = model<WxLeadDoc>('WebsiteCampaignLead', leadSchema, 'website_campaign_leads');
