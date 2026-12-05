import { Accordion, AccordionDetails, AccordionSummary, Box, Chip, Stack, Switch, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTranslation } from '@duncit/app-settings';
import type { FlagGroup } from './flag-groups';
import type { FeatureFlagRow } from './queries';
import FlagChildRow from './FlagChildRow';

interface Props {
  item: FlagGroup;
  /** Open by default (a search is narrowing the list). */
  expanded?: boolean;
  onToggle: (flag: FeatureFlagRow) => void;
  onEdit: (flag: FeatureFlagRow) => void;
}

/**
 * One product area: the group's own switch in the header, and every feature
 * inside it below. The group switch sits outside the expand button, so
 * flipping it never opens or closes the card.
 */
export default function FlagGroupCard({ item, expanded, onToggle, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { group, children, onCount } = item;
  const summaryId = `flag-group-${group.key}`;
  return (
    <Accordion defaultExpanded={expanded} disableGutters variant="outlined" data-testid={summaryId}>
      <Stack direction="row" sx={{ alignItems: 'center', pl: 1 }}>
        <Switch
          checked={group.enabled}
          onChange={() => onToggle(group)}
          slotProps={{ input: { 'aria-label': t('tech.featureFlags.switchFlag', { vars: { name: group.name } }) } }}
        />
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          aria-controls={`${summaryId}-content`}
          id={summaryId}
          sx={{ flex: 1, minWidth: 0 }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
                {group.name}
              </Typography>
              <Chip size="small" variant="outlined" label={group.key} sx={{ fontFamily: 'monospace' }} />
              <Chip
                size="small"
                color={group.enabled ? 'success' : 'default'}
                label={t('tech.featureFlags.countOn', { vars: { on: onCount, total: children.length } })}
              />
            </Stack>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {group.description || '—'}
            </Typography>
          </Box>
        </AccordionSummary>
      </Stack>
      <AccordionDetails id={`${summaryId}-content`} aria-labelledby={summaryId} sx={{ pt: 0 }}>
        {children.map((child) => (
          <FlagChildRow key={child.id} flag={child} groupName={group.name} onToggle={onToggle} onEdit={onEdit} />
        ))}
      </AccordionDetails>
    </Accordion>
  );
}
