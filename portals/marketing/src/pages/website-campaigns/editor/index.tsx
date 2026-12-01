import { useQuery } from '@apollo/client/react';
import { useParams, useSearchParams } from 'react-router';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import EditorPage from '../../website-experience/editor/EditorPage';
import { useEditorRound } from '../../website-experience/editor/useEditorRound';
import { useRegistry } from '../../website-experience/useExperience';
import { WEBSITE_CAMPAIGN, WEBSITE_CAMPAIGN_TEMPLATES, type CampaignData, type CampaignTemplatesData } from '../queries';
import { CAMPAIGN_SYSTEM } from '../system';
import WebsiteCampaignForm, { newCampaignValues, toCampaignValues } from '../website-campaign-form';

function CampaignEditorPage({ id }: Readonly<{ id: string | undefined }>) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const template = id ? null : params.get('template');
  const { timeZone } = useDateFormat({ timeZoneAware: true });
  const { registry, sites, loading, error } = useRegistry('CAMPAIGN');
  // Read from the server and kept out of the cache: nothing another query reads may start the form again.
  const saved = useQuery<CampaignData>(WEBSITE_CAMPAIGN, { variables: { id }, skip: !id, fetchPolicy: 'no-cache' });
  const templates = useQuery<CampaignTemplatesData>(WEBSITE_CAMPAIGN_TEMPLATES, { variables: { site: null }, skip: !template });
  const { key, canPublish, onReload } = useEditorRound(CAMPAIGN_SYSTEM, id, saved.refetch);
  const campaign = saved.data?.record ?? null;
  const start = templates.data?.websiteCampaignTemplates.find((one) => one.key === template);
  const ready = registry.size > 0 && (id ? campaign !== null : !template || Boolean(start));

  return (
    <EditorPage
      system={CAMPAIGN_SYSTEM}
      id={id}
      name={campaign?.name}
      newTitle={t('marketing.websiteCampaigns.newTitle')}
      notFoundText={t(id ? 'marketing.websiteCampaigns.notFound' : 'marketing.websiteExperience.template.gone')}
      loading={loading || saved.loading || templates.loading}
      error={error ?? saved.error ?? templates.error}
    >
      {ready && (
        <WebsiteCampaignForm
          key={key}
          campaign={campaign}
          initial={campaign ? toCampaignValues(campaign, registry) : newCampaignValues(registry, timeZone, start)}
          template={template}
          registry={registry}
          sites={sites}
          canPublish={canPublish}
          onReload={onReload}
        />
      )}
    </EditorPage>
  );
}

/** `/campaigns/website/new` writes a campaign, from a template when the address names one; `/campaigns/website/:id/edit` changes one. */
export default function WebsiteCampaignEditorPage() {
  const { id } = useParams<{ id: string }>();
  // As on the record's own page: a query must not follow the address half way through a move.
  return <CampaignEditorPage key={id ?? 'new'} id={id} />;
}
