import { isOptedOut } from '@/features/wa-leads/leadRules';
import { CrmAppWhatsappLeadOfPhoneDocument } from '@/graphql/whatsappGenerator';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';

/** The lead with this number, once the person is one; and why they may not be written to. */
export function useLeadOfPhone(phone: string, isLead: boolean) {
  const { t } = useTranslation();
  const { data } = useGqlQuery(
    CrmAppWhatsappLeadOfPhoneDocument,
    {
      input: {
        page: 1,
        page_size: 1,
        filters: [{ field: 'phone', op: 'eq' as const, value: phone }],
      },
    },
    { skip: !isLead || !phone },
  );
  const lead = data?.waUserLeads.items.find((item) => item.phone === phone) ?? null;
  return {
    lead,
    /** The answer came and no lead has this number. */
    missing: data !== null && !lead,
    blockedReason: lead && isOptedOut(lead) ? t('crmWaGen.person.optedOut') : null,
  };
}

export type LeadOfPhone = ReturnType<typeof useLeadOfPhone>;
