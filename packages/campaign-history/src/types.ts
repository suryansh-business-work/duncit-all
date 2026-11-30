import type {
  CampaignAudienceKind,
  CampaignChannel,
  CampaignEventLike,
  CampaignPersonType,
  CampaignRecipientLike,
  CampaignRecipientStatus,
  CampaignSkipReason,
  CampaignState,
} from '@duncit/utils';

/** A person's row in a campaign, with why they were left out or why it failed. */
export interface CampaignRecipientFields extends CampaignRecipientLike {
  id: string;
  person_type: CampaignPersonType;
  status: CampaignRecipientStatus;
  reason_code?: CampaignSkipReason | null;
  /** What the mail server or the gateway said. */
  reason: string;
}

/** One thing a person did with a campaign. */
export type CampaignEventFields = CampaignEventLike;

/** The campaign itself, as a person's page shows it. */
export interface CampaignFields {
  id: string;
  description: string;
  state: CampaignState;
  audience: { kind: CampaignAudienceKind; name: string };
  scheduled_at?: string | null;
  started_at?: string | null;
  sent_at?: string | null;
  ends_at?: string | null;
  created_by: string;
  error?: string | null;
  stats: { currency: string };
}

/** One campaign one person was part of. */
export interface PersonCampaign {
  /** The id of the person's own row in the campaign. */
  id: string;
  channel: CampaignChannel;
  campaign_id: string;
  /** Null for a campaign since deleted, or a message sent before there were campaigns. */
  campaign?: CampaignFields | null;
  title: string;
  recipient: CampaignRecipientFields;
}

export interface PersonCampaignPage {
  rows: PersonCampaign[];
  total: number;
  page: number;
  page_size: number;
}

/** A person's campaigns in a few figures. */
export interface PersonCampaignSummary {
  campaigns: number;
  sent: number;
  opened: number;
  clicked: number;
  unsubscribed: number;
  conversions: number;
  revenue: number;
  last_at?: string | null;
  by_channel: { channel: CampaignChannel; count: number }[];
}
