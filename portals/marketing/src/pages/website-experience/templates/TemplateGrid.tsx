import { Link as RouterLink } from 'react-router';
import { Box, Card, CardActions, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { componentWords } from '../list/record-columns';
import { newRecordPath } from '../paths';

export interface TemplateItem {
  key: string;
  name: string;
  description: string;
  /** What it is for, in words. */
  about: string;
  components: readonly { type: string; enabled: boolean }[];
}

interface Props {
  templates: readonly TemplateItem[] | undefined;
  path: string;
  canCreate: boolean;
}

/** Starting points: what each one holds, and the way to start from it. */
export default function TemplateGrid({ templates, path, canCreate }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!templates) return <Skeleton variant="rectangular" height={240} sx={{ borderRadius: 1 }} data-testid="templates-loading" />;
  if (templates.length === 0) return <EmptyState compact title={t('marketing.websiteExperience.template.empty')} />;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', xl: 'repeat(3, 1fr)' } }}>
      {templates.map(({ key, name, description, about, components }) => (
        <Card key={key} variant="outlined" component="section" aria-label={name} data-testid={`template-${key}`} sx={{ display: 'flex', flexDirection: 'column' }}>
          <CardContent sx={{ flex: 1 }}>
            <Stack spacing={1}>
              <Typography variant="overline" sx={{ color: 'text.secondary' }}>
                {about}
              </Typography>
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                {name}
              </Typography>
              <Typography variant="body2">{description}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {componentWords(t, components)}
              </Typography>
            </Stack>
          </CardContent>
          {canCreate && (
            <CardActions>
              <DuncitButton size="small" component={RouterLink} to={newRecordPath(path, key)} aria-label={t('marketing.websiteExperience.template.useNamed', { vars: { name } })}>
                {t('marketing.websiteExperience.template.use')}
              </DuncitButton>
            </CardActions>
          )}
        </Card>
      ))}
    </Box>
  );
}
