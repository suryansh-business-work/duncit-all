import { useMemo } from 'react';
import { FormProvider, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertTitle, Box, Stack, Typography } from '@mui/material';
import { flattenErrors } from '../flattenErrors';
import { useLeadFormSubmit } from '../useLeadFormSubmit';
import LeadFormActions from '../../components/LeadFormActions';
import LeadDuplicateCheck from '../../components/lead-duplicates/LeadDuplicateCheck';
import FormAccordion from '../../components/FormAccordion';
import { hostLeadSchema } from './host-lead.schema';
import { hostLeadInitialValues, type HostLeadFormValues } from './host-lead.types';
import HostBasicSection from './sections/HostBasicSection';
import HostContactsSection from './sections/HostContactsSection';
import HostPreferencesSection from './sections/HostPreferencesSection';
import HostBudgetSection from './sections/HostBudgetSection';
import HostTimelineSection from './sections/HostTimelineSection';
import HostReachSection from './sections/HostReachSection';
import HostWebsiteSection from './sections/HostWebsiteSection';
import LeadSocialSection from '../fields/LeadSocialSection';
import LeadServicesSection from '../fields/LeadServicesSection';
import HostBrandingSection from './sections/HostBrandingSection';
import HostDynamicSection from './sections/HostDynamicSection';
import HostTrackingSection from './sections/HostTrackingSection';
import type { CrmOptionGroup } from '../../api/crm.types';
import { useTranslation } from '@duncit/shell';
import { withSocialLinks } from '../validation/socialLinks';

interface Props {
  config: CrmOptionGroup;
  initialValues?: HostLeadFormValues;
  submitting?: boolean;
  submitLabel?: string;
  onSubmit: (values: HostLeadFormValues) => Promise<void> | void;
  onCancel?: () => void;
  /** Save without leaving the form ("Update & Continue"). */
  onSubmitAndContinue?: (values: HostLeadFormValues) => Promise<void> | void;
  continueLabel?: string;
  /** The lead being edited, so the duplicate check never matches it; absent on a new lead. */
  leadId?: string;
}

const SECTIONS: Array<{ titleKey: string; expanded?: boolean; paths: string[] }> = [
  { titleKey: 'crm.forms.sections.basicDetails', expanded: true, paths: ['super_category_id', 'host_name', 'host_type', 'organization_name', 'city', 'area'] },
  { titleKey: 'crm.forms.sections.contactDetails', paths: ['contacts'] },
  {
    titleKey: 'crm.forms.sections.eventPreferences',
    paths: ['interests', 'expected_audience_size', 'frequency', 'need_venue', 'need_vendor'],
  },
  { titleKey: 'crm.forms.sections.budgetRevenue', paths: ['budget_range', 'revenue_models'] },
  { titleKey: 'crm.forms.sections.timeline', paths: ['preferred_event_date', 'preferred_day', 'preferred_time_slot'] },
  { titleKey: 'crm.common.social', paths: ['instagram_link', 'social_links'] },
  {
    titleKey: 'crm.forms.sections.reach',
    paths: ['community_link', 'community_size', 'previous_events_hosted', 'past_attendees', 'host_intent_scores'],
  },
  { titleKey: 'crm.common.website', paths: ['website'] },
  { titleKey: 'shell.nav.servicesOffered', paths: ['services_offered'] },
  { titleKey: 'crm.forms.sections.photoTags', paths: ['profile_photo_url', 'tags'] },
  { titleKey: 'crm.common.customFields2', paths: ['dynamic_values_json'] },
  {
    titleKey: 'crm.forms.sections.internalTracking',
    paths: ['lead_source', 'assigned_to', 'lead_status', 'priority', 'next_follow_up_date', 'notes'],
  },
];

export default function HostLeadForm({
  config,
  initialValues,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
  onSubmitAndContinue,
  continueLabel,
  leadId,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const submitLabelText = submitLabel ?? t('crm.forms.saveHostLead');

  const schema = useMemo(() => withSocialLinks(hostLeadSchema, t), [t]);

  const methods = useForm<HostLeadFormValues, any, HostLeadFormValues>({
    resolver: zodResolver(schema, undefined, { raw: true }) as unknown as Resolver<HostLeadFormValues, any, HostLeadFormValues>,
    mode: 'onChange',
    defaultValues: initialValues ?? hostLeadInitialValues,
  });
  const { errors, submitCount, isValid } = methods.formState;
  const flat = submitCount > 0 ? flattenErrors(errors) : [];

  const { status, continuing, handle, handleContinue } = useLeadFormSubmit(methods, onSubmit, onSubmitAndContinue);

  return (
    <FormProvider {...methods}>
      <form onSubmit={handle} noValidate>
        <Stack spacing={1.25}>
          {status && <Alert severity="error" data-testid="lead-form-status">{status}</Alert>}
          {flat.length > 0 && (
            <Alert severity="error" data-testid="lead-form-errors">
              <AlertTitle>
                {flat.length} {flat.length === 1 ? 'field has' : 'fields have'} validation errors
              </AlertTitle>
              <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
                {flat.map((entry) => (
                  <li key={entry.path}>
                    <Typography component="span" sx={{ fontWeight: 700 }}>{entry.label}:</Typography>{' '}
                    <Typography component="span" variant="body2">{entry.message}</Typography>
                  </li>
                ))}
              </Box>
            </Alert>
          )}
          <HostSections config={config} />
          <LeadDuplicateCheck entityType="HOST_LEAD" leadId={leadId} />
          <LeadFormActions
            submitLabel={submitLabelText}
            submitting={submitting}
            continuing={continuing}
            invalid={submitCount > 0 && !isValid}
            continueLabel={continueLabel}
            onContinue={handleContinue}
            onCancel={onCancel}
          />
        </Stack>
      </form>
    </FormProvider>
  );
}

function HostSections({ config }: Readonly<{ config: CrmOptionGroup }>) {
  const { t } = useTranslation();
  const components = [
    <HostBasicSection key="basic" config={config} />,
    <HostContactsSection key="contacts" />,
    <HostPreferencesSection key="preferences" config={config} />,
    <HostBudgetSection key="budget" config={config} />,
    <HostTimelineSection key="timeline" config={config} />,
    <LeadSocialSection key="social" />,
    <HostReachSection key="reach" />,
    <HostWebsiteSection key="website" />,
    <LeadServicesSection key="services" appliesTo="HOST" />,
    <HostBrandingSection key="branding" />,
    <HostDynamicSection key="dynamic" />,
    <HostTrackingSection key="tracking" config={config} />,
  ];
  return (
    <>
      {SECTIONS.map((section, idx) => (
        <FormAccordion
          key={section.titleKey}
          title={t('crm.forms.sections.numbered', { vars: { n: idx + 1, title: t(section.titleKey) } })}
          defaultExpanded={section.expanded}
          fieldPaths={section.paths}
        >
          {components[idx]}
        </FormAccordion>
      ))}
    </>
  );
}
