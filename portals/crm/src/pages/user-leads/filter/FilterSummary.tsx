import { Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { WaLeadFilter } from '@duncit/utils';
import type { LeadFacets } from '../waLeads.gql';
import { groupText, ruleText } from './ruleText';

interface Props {
  filter: WaLeadFilter | null;
  /** The open list's name, or nothing. */
  listName: string;
  facets: LeadFacets | null;
  onChange: (filter: WaLeadFilter | null) => void;
  onCloseList: () => void;
  onClear: () => void;
}

/** What the table is limited to, in words: the open list, each rule and each group, every one removable. */
export default function FilterSummary({ filter, listName, facets, onChange, onCloseList, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!filter && !listName) return null;

  const rules = (filter?.rules ?? []).map((rule) => ({ rule, text: ruleText(rule, t, facets) }));
  const groups = (filter?.groups ?? []).map((group) => ({ group, text: groupText(group, t, facets) }));
  const many = rules.length + groups.length > 1;

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid="wa-filter-summary">
      {listName && <Chip size="small" color="primary" label={t('crmWaLeads.filter.inList', { vars: { name: listName } })} onDelete={onCloseList} />}
      {filter && many && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {filter.match === 'ANY' ? t('crmWaLeads.filter.any') : t('crmWaLeads.filter.all')}
        </Typography>
      )}
      {filter &&
        rules.map(({ rule, text }) => (
          <Chip
            key={JSON.stringify(rule)}
            size="small"
            variant="outlined"
            label={text}
            onDelete={() => onChange({ ...filter, rules: filter.rules.filter((item) => item !== rule) })}
          />
        ))}
      {filter &&
        groups.map(({ group, text }) => (
          <Chip
            key={JSON.stringify(group)}
            size="small"
            variant="outlined"
            label={text}
            onDelete={() => onChange({ ...filter, groups: filter.groups.filter((item) => item !== group) })}
          />
        ))}
      <DuncitButton size="small" onClick={onClear}>
        {t('crmWaLeads.filter.clear')}
      </DuncitButton>
    </Stack>
  );
}
