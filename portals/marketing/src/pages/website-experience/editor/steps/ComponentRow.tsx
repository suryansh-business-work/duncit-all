import { useFormContext } from 'react-hook-form';
import { Box, Paper, Stack, Typography } from '@mui/material';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { RhfSwitch } from '@duncit/forms';
import { ActionsMenu } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { pageOptions } from '../../registry';
import type { ComponentDef, ExperienceFormValues, Placement, SiteDef } from '../../types';
import PagesField from '../fields/PagesField';
import PlacementSelect from './PlacementSelect';

export interface RowActions {
  move: (from: number, to: number) => void;
  duplicate: (index: number) => void;
  remove: (index: number) => void;
}

interface Props {
  index: number;
  count: number;
  def: ComponentDef;
  /** What it is called in this record. */
  name: string;
  placement: Placement;
  sites: readonly SiteDef[];
  actions: RowActions;
}

/** One component: whether it is on, where it goes and on which pages. */
export default function ComponentRow({ index, count, def, name, placement, sites, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const pages = pageOptions(sites, placement);
  const ownPage = placement === 'PAGE';

  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-label={name} data-testid={`component-row-${index}`}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
            {name}
          </Typography>
          <Stack direction="row" sx={{ alignItems: 'center' }}>
            <RhfSwitch control={control} name={`components.${index}.enabled`} label={t('marketing.websiteExperience.componentOn')} />
            <ActionsMenu
              buttonLabel={t('marketing.websiteExperience.optionsFor', { vars: { name } })}
              actions={[
                { key: 'up', label: t('marketing.websiteExperience.moveUp'), icon: <ArrowUpwardIcon fontSize="small" />, onClick: () => actions.move(index, index - 1), disabled: index === 0 },
                { key: 'down', label: t('marketing.websiteExperience.moveDown'), icon: <ArrowDownwardIcon fontSize="small" />, onClick: () => actions.move(index, index + 1), disabled: index === count - 1 },
                { key: 'duplicate', label: t('marketing.websiteExperience.action.duplicate'), icon: <ContentCopyIcon fontSize="small" />, onClick: () => actions.duplicate(index), hidden: ownPage },
                { key: 'remove', label: t('marketing.websiteExperience.removeComponent'), icon: <DeleteOutlineIcon fontSize="small" />, onClick: () => actions.remove(index), destructive: true },
              ]}
            />
          </Stack>
        </Stack>
        <PlacementSelect index={index} def={def} sites={sites} />
        {!ownPage && (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            <PagesField name={`components.${index}.pages`} label={t('marketing.websiteExperience.pages')} hint={t('marketing.websiteExperience.pagesHint')} options={pages} />
            <PagesField name={`components.${index}.exclude_pages`} label={t('marketing.websiteExperience.excludePages')} hint={t('marketing.websiteExperience.excludePagesHint')} options={pages} />
          </Box>
        )}
      </Stack>
    </Paper>
  );
}
