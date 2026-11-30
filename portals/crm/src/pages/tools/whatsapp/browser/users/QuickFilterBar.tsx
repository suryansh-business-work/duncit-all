import { Chip, Paper, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation, type Translate } from '@duncit/shell';
import type { ContactFacets } from '../browser.gql';
import FacetPicker from './FacetPicker';
import { QUICK_FILTERS, type QuickFilters } from './quickFilters';

interface Props {
  quick: QuickFilters;
  facets: ContactFacets | undefined;
}

/** Every quick filter that is on, in words. */
function activeNames(t: Translate, quick: QuickFilters): string[] {
  const refs = [
    quick.group ? t('crmWaGen.filters.groupIs', { vars: { name: quick.group.name } }) : null,
    quick.community ? t('crmWaGen.filters.communityIs', { vars: { name: quick.community.name } }) : null,
  ].filter((name): name is string => name !== null);
  return [...refs, ...QUICK_FILTERS.filter((item) => quick.on.includes(item.key)).map((item) => t(item.labelKey))];
}

/** Group, community and the one-click filters of the people table, and what is on now. */
export default function QuickFilterBar({ quick, facets }: Readonly<Props>) {
  const { t } = useTranslation();
  const names = activeNames(t, quick);
  return (
    <Paper variant="outlined" component="section" aria-label={t('crmWaGen.filters.title')} sx={{ p: 1.5 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <FacetPicker
            label={t('crmWaGen.filters.group')}
            placeholder={t('crmWaGen.filters.anyGroup')}
            options={facets?.groups ?? []}
            value={quick.group}
            onChange={quick.setGroup}
          />
          <FacetPicker
            label={t('crmWaGen.filters.community')}
            placeholder={t('crmWaGen.filters.anyCommunity')}
            options={facets?.communities ?? []}
            value={quick.community}
            onChange={quick.setCommunity}
          />
          {QUICK_FILTERS.map((item) => {
            const active = quick.on.includes(item.key);
            return (
              <Chip
                key={item.key}
                clickable
                aria-pressed={active}
                color={active ? 'primary' : 'default'}
                variant={active ? 'filled' : 'outlined'}
                icon={active ? <CheckIcon /> : undefined}
                label={t(item.labelKey)}
                onClick={() => quick.toggle(item.key)}
              />
            );
          })}
        </Stack>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" role="status" sx={{ color: 'text.secondary' }}>
            {names.length === 0
              ? t('crmWaGen.filters.none')
              : t('crmWaGen.filters.active', { count: names.length, vars: { names: names.join(', ') } })}
          </Typography>
          {names.length === 0 ? null : (
            <DuncitButton size="small" startIcon={<FilterAltOffIcon />} onClick={quick.clear}>
              {t('crmWaGen.filters.clear')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}
