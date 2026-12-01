import { Chip, List, ListItem, ListItemText, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { DEVICE_LABEL, PLACEMENT_LABEL, siteNames } from '../copy/words';
import { componentNames } from '../editor/component-names';
import type { ApiComponent } from '../types';

/** What the record puts on the websites: each component, where, on which pages and screens. */
export default function ComponentsCard({ components }: Readonly<{ components: readonly ApiComponent[] }>) {
  const { t } = useTranslation();
  const names = componentNames(components, t);
  const detailOf = ({ placement, pages, devices, site_overrides }: ApiComponent): string => {
    const where = pages.length > 0 ? pages.join(', ') : t('marketing.websiteExperience.everyPage');
    const screens = devices.map((device) => t(DEVICE_LABEL[device])).join(', ');
    const different = site_overrides.length > 0 ? t('marketing.websiteExperience.differsOn', { vars: { sites: siteNames(t, site_overrides.map(({ site }) => site)) } }) : '';
    return [t(PLACEMENT_LABEL[placement]), where, screens, different].filter(Boolean).join(' · ');
  };

  return (
    <SectionCard title={t('marketing.websiteExperience.components')}>
      {components.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.websiteExperience.noComponents')}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={t('marketing.websiteExperience.components')}>
          {components.map((component) => (
            <ListItem key={component.id} disableGutters>
              <ListItemText primary={names[component.id]} secondary={detailOf(component)} />
              <Chip size="small" color={component.enabled ? 'success' : 'default'} variant="outlined" label={t(component.enabled ? 'marketing.websiteExperience.componentOn' : 'marketing.websiteExperience.componentOff')} />
            </ListItem>
          ))}
        </List>
      )}
    </SectionCard>
  );
}
