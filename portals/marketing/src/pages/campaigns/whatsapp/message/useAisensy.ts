import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import { campaignFor, statusKey, templateFor, useAisensyCatalogue, type AisensyCampaign, type AisensyTemplate } from '../communications';
import { WHATSAPP_MESSAGE_SETUP, WHATSAPP_TRACKED_BASE, type WhatsappVariable } from '../queries';
import { isOurs } from './links';
import { knownVariables, type KnownVariables } from './variables';

interface Setup {
  waCampaignConfigured: boolean;
  waCampaignVariables: WhatsappVariable[];
}

/** What AiSensy and the server say a message may be, as far as they have answered. */
export interface MessageRules {
  /** The variables a value may name. */
  known: KnownVariables;
  /** Why this AiSensy campaign cannot be sent; null when it can. */
  campaignProblem: (name: string) => string | null;
  /** Whether a button of that campaign's template opens one of our own links; null while nobody can say. */
  isOurs: (name: string, index: number) => boolean | null;
}

interface Catalogue {
  campaigns: AisensyCampaign[];
  templates: AisensyTemplate[];
  loading: boolean;
  /** AiSensy refused, or nobody has given us a key to ask it with. */
  unreadable: boolean;
}

export const isLive = ({ status }: Pick<AisensyCampaign, 'status'>): boolean => statusKey(status) === 'LIVE';
const isApproved = ({ status }: AisensyTemplate): boolean => statusKey(status) === 'APPROVED';

/** Why this AiSensy campaign cannot be sent, or null. Meta and AiSensy refuse one message at a time; this says it once, before any is paid for. */
export function campaignProblem(t: T, { campaigns, templates, loading, unreadable }: Catalogue, name: string): string | null {
  const campaign = campaignFor(name, campaigns);
  if (!campaign) {
    if (loading) return t('marketing.campaigns.whatsapp.wait');
    return unreadable ? t('marketing.campaigns.whatsapp.unreadable') : t('marketing.campaigns.whatsapp.gone');
  }
  if (!isLive(campaign)) return t('marketing.campaigns.whatsapp.notLive', { vars: { status: campaign.status } });
  const template = templateFor(name, campaigns, templates);
  return template && !isApproved(template) ? t('marketing.campaigns.whatsapp.notApproved', { vars: { status: template.status } }) : null;
}

/**
 * AiSensy's campaigns and templates, with what else a WhatsApp message is written
 * by: where our own links start, and the variables a value may name.
 */
export function useAisensy() {
  const { t } = useTranslation();
  const { configured, campaigns, templates, loading, error, refetch } = useAisensyCatalogue();
  const base = useQuery<{ whatsappTrackedBase: string }>(WHATSAPP_TRACKED_BASE).data?.whatsappTrackedBase ?? '';
  const setup = useQuery<Setup>(WHATSAPP_MESSAGE_SETUP);
  const variables = setup.data?.waCampaignVariables;

  const rules = useMemo<MessageRules>(() => {
    const catalogue = { campaigns, templates, loading, unreadable: Boolean(error) || !configured };
    return {
      known: variables ? knownVariables(variables.map(({ name }) => name)) : null,
      campaignProblem: (name) => (name ? campaignProblem(t, catalogue, name) : null),
      isOurs: (name, index) => {
        const template = templateFor(name, campaigns, templates);
        return template && base ? isOurs(template.cta_buttons[index], base) : null;
      },
    };
  }, [base, campaigns, configured, error, loading, t, templates, variables]);

  return {
    configured,
    campaigns,
    templates,
    loading,
    error,
    refetch,
    /** Where our own links start; empty until it is known. */
    base,
    variables: variables ?? [],
    variablesError: setup.error,
    /** Whether the Tech portal holds the key messages are sent with; unknown counts as yes. */
    hasKey: setup.data?.waCampaignConfigured !== false,
    rules,
  };
}

export type Aisensy = ReturnType<typeof useAisensy>;
