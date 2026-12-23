import { Alert, Box, Stack } from '@mui/material';
import { useUserData } from '@duncit/user-context';
import { useProductVisibility } from '@duncit/app-settings';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '../../i18n';
import { activeSection, visibleSections } from '../../config/partner-sections';
import { useActiveStudio } from '../../components/studio/useActiveStudio';
import { useStudioCopy } from '../../components/studio/studioCopy';
import { LEARNING_STUDIO_PARAM, STUDIO_LEARNING_APP } from './learning';
import LearningStudio from './LearningStudio';

const TABS_ID = 'learning-studio';

/**
 * Learning: the how-to videos of each studio the partner runs, one tab per
 * studio (kept in `?studio=`), opening on the studio they are working in.
 * Open to every signed-in partner; somebody with no studio is told where the
 * videos will come from.
 */
export default function LearningPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const { visible: products } = useProductVisibility();
  const activeRole = useActiveStudio();
  const copy = useStudioCopy();
  const held = visibleSections(user?.roles, products);
  const open = activeSection(user?.roles, products, activeRole);
  const items = held.map((section) => ({ value: STUDIO_LEARNING_APP[section.mode], label: copy[section.role].name }));
  const tabs = useTabParam({ items, fallback: open ? STUDIO_LEARNING_APP[open.mode] : '', param: LEARNING_STUDIO_PARAM });

  return (
    <Stack spacing={2}>
      <PageHeader title={t('partners.learning.title')} subtitle={t('partners.learning.subtitle')} />
      {items.length > 1 && (
        <DuncitTabs {...tabs} idPrefix={TABS_ID} aria-label={t('partners.learning.studiosLabel')} searchable={false} />
      )}
      {tabs.value ? (
        <Box {...(items.length > 1 ? tabPanelProps(TABS_ID, tabs.value) : {})}>
          <LearningStudio key={tabs.value} app={tabs.value} />
        </Box>
      ) : (
        <Alert severity="info">{t('partners.learning.noStudio')}</Alert>
      )}
    </Stack>
  );
}
