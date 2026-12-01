import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import TemplateGrid from '../../website-experience/templates/TemplateGrid';
import { WEBSITE_OCCASION_TEMPLATES, WEBSITE_OCCASION_TYPES, type OccasionTemplatesData, type OccasionTypesData } from '../queries';
import { OCCASION_SYSTEM } from '../system';

/** Starting points for an occasion. */
export default function OccasionTemplates({ canCreate }: Readonly<{ canCreate: boolean }>) {
  const { data, error } = useQuery<OccasionTemplatesData>(WEBSITE_OCCASION_TEMPLATES);
  const types = useQuery<OccasionTypesData>(WEBSITE_OCCASION_TYPES);
  const typeName = (key: string) => types.data?.websiteOccasionTypes.find((type) => type.key === key)?.name ?? key;
  const templates = data?.websiteOccasionTemplates.map(({ key, name, description, occasion_type, components }) => ({ key, name, description, about: typeName(occasion_type), components }));

  if (error && !data) return <Alert severity="error">{parseApiError(error)}</Alert>;
  return <TemplateGrid templates={templates} path={OCCASION_SYSTEM.path} canCreate={canCreate} />;
}
