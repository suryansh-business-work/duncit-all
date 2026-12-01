import { Paper, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { LeadFacets } from '../waLeads.gql';
import type { DraftGroup, DraftRule } from './filterDraft';
import FilterRuleRow from './FilterRuleRow';

interface Props {
  title: string;
  group: DraftGroup;
  facets: LeadFacets | null;
  canAddRule: boolean;
  onMatch: (match: 'ALL' | 'ANY') => void;
  onAddRule: () => void;
  onChangeRule: (rule: DraftRule) => void;
  onRemoveRule: (ruleId: string) => void;
  /** Left out for the filter itself, which cannot be removed. */
  onRemove?: () => void;
}

/** A set of rules that must all match, or of which any may. */
export default function FilterGroupBox({ title, group, facets, canAddRule, onMatch, onAddRule, onChangeRule, onRemoveRule, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 2 }} role="group" aria-label={title} data-testid="wa-filter-group">
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ flex: 1 }}>
            {title}
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={group.match}
            aria-label={t('crmWaLeads.filter.matchLabel', { vars: { title } })}
            onChange={(_, match: 'ALL' | 'ANY' | null) => {
              if (match) onMatch(match);
            }}
          >
            <ToggleButton value="ALL">{t('crmWaLeads.filter.all')}</ToggleButton>
            <ToggleButton value="ANY">{t('crmWaLeads.filter.any')}</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
        {group.rules.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('crmWaLeads.filter.noRules')}
          </Typography>
        )}
        {group.rules.map((rule) => (
          <FilterRuleRow key={rule.id} rule={rule} facets={facets} onChange={onChangeRule} onRemove={() => onRemoveRule(rule.id)} />
        ))}
        <Stack direction="row" spacing={1}>
          <DuncitButton size="small" startIcon={<AddIcon />} disabled={!canAddRule} onClick={onAddRule}>
            {t('crmWaLeads.filter.addRule')}
          </DuncitButton>
          {onRemove && (
            <DuncitButton size="small" color="error" startIcon={<DeleteIcon />} onClick={onRemove}>
              {t('crmWaLeads.filter.removeGroup')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}
