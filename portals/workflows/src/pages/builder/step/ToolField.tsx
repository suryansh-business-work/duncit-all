import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, Box, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { StatusChip, useDebouncedValue } from '@duncit/ui';
import { asText } from '../../../canvas/text';
import { TOOL, TOOL_CATEGORIES, TOOLS } from '../../../graphql/operations';
import { RISK_COLORS, RISK_KEYS } from '../../../lib/labels';
import type { Tool } from '../../../lib/types';
import type { FieldProps } from './FieldInput';

/** What choosing a tool means: whether it changes data, and whether it waits for a person. */
function ToolFacts({ tool }: Readonly<{ tool: Tool }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.75}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <StatusChip status={tool.risk} colorMap={RISK_COLORS} label={t(RISK_KEYS[tool.risk])} />
        {tool.always_asks ? <Chip size="small" color="warning" variant="outlined" label={t('workflows.step.alwaysAsks')} /> : null}
        {!tool.always_asks && tool.risky ? <Chip size="small" variant="outlined" label={t('workflows.step.asksWhenRisky')} /> : null}
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {tool.summary}
      </Typography>
    </Stack>
  );
}

/** Any Duncit tool, found by words or by area. */
export default function ToolField({ field, label, value, error, onChange }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const name = asText(value);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const words = useDebouncedValue(search, 250);
  const found = useQuery<{ workflowTools: { tools: Tool[] } }>(TOOLS, { variables: { search: words, category: category || null, page_size: 40 } });
  const chosen = useQuery<{ workflowTool: Tool }>(TOOL, { variables: { name }, skip: !name });
  const areas = useQuery<{ workflowToolCategories: { key: string; label: string; count: number }[] }>(TOOL_CATEGORIES);
  const options = (found.data ?? found.previousData)?.workflowTools.tools ?? [];
  const tool = name ? (chosen.data?.workflowTool ?? null) : null;
  return (
    <Stack spacing={1}>
      <TextField select size="small" label={t('workflows.step.area')} value={category} onChange={(event) => setCategory(event.target.value)}>
        <MenuItem value="">{t('workflows.step.allAreas')}</MenuItem>
        {(areas.data?.workflowToolCategories ?? []).map((area) => (
          <MenuItem key={area.key} value={area.key}>
            {`${area.label} (${area.count})`}
          </MenuItem>
        ))}
      </TextField>
      <Autocomplete<Tool>
        size="small"
        options={options}
        // The server already matched the words, in Duncit's own terms.
        filterOptions={(all) => all}
        loading={found.loading}
        noOptionsText={t('workflows.step.noTools')}
        value={tool}
        getOptionLabel={(option) => option.name}
        isOptionEqualToValue={(a, b) => a.name === b.name}
        onInputChange={(_event, text, reason) => setSearch(reason === 'input' ? text : '')}
        onChange={(_event, next) => onChange(next?.name ?? '')}
        renderOption={({ key, ...props }, option) => (
          <Box component="li" key={key} {...props}>
            <Stack sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-all' }}>
                {option.name}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {option.summary}
              </Typography>
            </Stack>
          </Box>
        )}
        renderInput={(params) => <TextField {...params} label={label} required={field.required} placeholder={t('workflows.step.searchTool')} error={Boolean(error)} helperText={error ?? field.help} />}
      />
      {tool ? <ToolFacts tool={tool} /> : null}
    </Stack>
  );
}
