import { useQuery } from '@apollo/client/react';
import { useParams, useSearchParams } from 'react-router';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import EditorPage from '../../website-experience/editor/EditorPage';
import { useEditorRound } from '../../website-experience/editor/useEditorRound';
import { useRegistry } from '../../website-experience/useExperience';
import { WEBSITE_OCCASION, WEBSITE_OCCASION_TEMPLATES, WEBSITE_OCCASION_TYPES, type OccasionData, type OccasionTemplatesData, type OccasionTypesData } from '../queries';
import { OCCASION_SYSTEM } from '../system';
import WebsiteOccasionForm, { newOccasionValues, toOccasionValues } from '../website-occasion-form';

function OccasionEditorPage({ id }: Readonly<{ id: string | undefined }>) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const template = id ? null : params.get('template');
  const { timeZone } = useDateFormat({ timeZoneAware: true });
  const { registry, sites, loading, error } = useRegistry('OCCASION');
  // Read from the server and kept out of the cache: nothing another query reads may start the form again.
  const saved = useQuery<OccasionData>(WEBSITE_OCCASION, { variables: { id }, skip: !id, fetchPolicy: 'no-cache' });
  const templates = useQuery<OccasionTemplatesData>(WEBSITE_OCCASION_TEMPLATES, { skip: !template });
  const kinds = useQuery<OccasionTypesData>(WEBSITE_OCCASION_TYPES);
  const { key, canPublish, onReload } = useEditorRound(OCCASION_SYSTEM, id, saved.refetch);
  const occasion = saved.data?.record ?? null;
  const types = kinds.data?.websiteOccasionTypes;
  const start = templates.data?.websiteOccasionTemplates.find((one) => one.key === template);
  const ready = registry.size > 0 && (id ? occasion !== null : !template || Boolean(start));

  return (
    <EditorPage
      system={OCCASION_SYSTEM}
      id={id}
      name={occasion?.name}
      newTitle={t('marketing.websiteOccasions.newTitle')}
      notFoundText={t(id ? 'marketing.websiteOccasions.notFound' : 'marketing.websiteExperience.template.gone')}
      loading={loading || saved.loading || templates.loading || kinds.loading}
      error={error ?? saved.error ?? templates.error ?? kinds.error}
    >
      {ready && types && (
        <WebsiteOccasionForm
          key={key}
          occasion={occasion}
          initial={occasion ? toOccasionValues(occasion, registry) : newOccasionValues(registry, timeZone, types, start)}
          template={template}
          types={types}
          registry={registry}
          sites={sites}
          canPublish={canPublish}
          onReload={onReload}
        />
      )}
    </EditorPage>
  );
}

/** `/occasions/website/new` writes an occasion, from a template when the address names one; `/occasions/website/:id/edit` changes one. */
export default function WebsiteOccasionEditorPage() {
  const { id } = useParams<{ id: string }>();
  // As on the record's own page: a query must not follow the address half way through a move.
  return <OccasionEditorPage key={id ?? 'new'} id={id} />;
}
