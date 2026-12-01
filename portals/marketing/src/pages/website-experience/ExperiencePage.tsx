import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { EmptyState, Loader, PageHeader, PageIntro } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { newRecordPath } from './paths';
import type { ExperienceSystem } from './system';
import { usePermissions, type Permissions } from './useExperience';

interface Props<T extends string> {
  system: ExperienceSystem;
  title: string;
  subtitle: string;
  summary: string;
  steps: readonly string[];
  createLabel: string;
  items: readonly DuncitTabItem<T>[];
  /** The first tab. */
  fallback: T;
  panel: (tab: T, can: Permissions['can']) => ReactNode;
}

/** What a person without access to a system sees of it. */
export function NoAccess() {
  const { t } = useTranslation();
  return <EmptyState icon={<LockOutlinedIcon />} title={t('marketing.websiteExperience.noAccess')} body={t('marketing.websiteExperience.noAccessText')} data-testid="no-access" />;
}

/** The frame of a system's main page: its header, its tabs in the address, and nothing the person may not see. */
export default function ExperiencePage<T extends string>({ system, title, subtitle, summary, steps, createLabel, items, fallback, panel }: Readonly<Props<T>>) {
  const { known, error, can } = usePermissions();
  const tabs = useTabParam<T>({ items, fallback });
  const { path, permissions, id } = system;

  if (error) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">{parseApiError(error)}</Alert>
      </Box>
    );
  }
  if (!known) return <Loader />;
  if (!can(permissions.view)) return <NoAccess />;
  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid={`${id}-page`}>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          can(permissions.create) && (
            <DuncitButton variant="contained" startIcon={<AddIcon />} component={RouterLink} to={newRecordPath(path)}>
              {createLabel}
            </DuncitButton>
          )
        }
      />
      <PageIntro id={`marketing.${id}`} summary={summary} steps={[...steps]} dismissible />
      <DuncitTabs {...tabs} idPrefix={id} variant="scrollable" scrollButtons="auto" />
      <Box {...tabPanelProps(id, tabs.value)}>{panel(tabs.value, can)}</Box>
    </Stack>
  );
}
