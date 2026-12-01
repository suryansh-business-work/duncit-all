import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Box, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import OverrideFields from '../../website-experience/component-form/OverrideFields';
import { componentNames } from '../../website-experience/editor/component-names';
import type { FieldValues, Registry } from '../../website-experience/types';
import { CAMPAIGN_SYSTEM } from '../system';
import type { CampaignFormValues } from './website-campaign.types';

interface Props {
  index: number;
  registry: Registry;
  onRemove: () => void;
}

const NONE: FieldValues = {};

/** What the variant shows otherwise, a component at a time. */
function VariantOverrides({ index, registry }: Readonly<Omit<Props, 'onRemove'>>) {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<CampaignFormValues>();
  const components = useWatch({ control, name: 'components' });
  const overrides = useWatch({ control, name: `variants.${index}.overrides` });
  const [picked, setPicked] = useState('');
  const names = componentNames(components, t);
  const component = components.find(({ id }) => id === picked) ?? components[0];
  const def = component && registry.get(component.type);
  if (!component || !def) return null;

  const found = overrides.findIndex((override) => override.component_id === component.id);
  const at = found === -1 ? overrides.length : found;
  const change = (values: FieldValues) => {
    const kept = { component_id: component.id, values };
    const next = found === -1 ? [...overrides, kept] : overrides.map((override, position) => (position === found ? kept : override));
    setValue(`variants.${index}.overrides`, next.filter((override) => Object.keys(override.values).length > 0), { shouldDirty: true });
  };

  return (
    <Stack spacing={1.5}>
      <TextField select size="small" label={t('marketing.websiteCampaigns.variant.component')} value={component.id} onChange={(event) => setPicked(event.target.value)} sx={{ maxWidth: 360 }}>
        {components.map(({ id }) => (
          <MenuItem key={id} value={id}>
            {names[id]}
          </MenuItem>
        ))}
      </TextField>
      <OverrideFields
        key={component.id}
        prefix={`variants.${index}.overrides.${at}.values`}
        def={def}
        base={component.values}
        values={overrides[at]?.values ?? NONE}
        folder={CAMPAIGN_SYSTEM.folder}
        emptyText={t('marketing.websiteCampaigns.variant.sameComponent')}
        onChange={change}
      />
    </Stack>
  );
}

/** One version of the campaign in a test: what it is called, its share of visitors and what it changes. */
export default function VariantCard({ index, registry, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<CampaignFormValues>();
  const key = useWatch({ control, name: `variants.${index}.key` });
  const title = t('marketing.websiteCampaigns.variant.title', { vars: { key } });
  const isControl = index === 0;

  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-label={title} data-testid={`variant-${key}`}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="subtitle1" component="h4">
            {title}
          </Typography>
          {!isControl && (
            <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={onRemove}>
              {t('marketing.websiteCampaigns.variant.remove', { vars: { key } })}
            </DuncitButton>
          )}
        </Stack>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' } }}>
          <RhfTextField control={control} name={`variants.${index}.name`} size="small" required label={t('shell.common.name')} />
          <RhfTextField control={control} name={`variants.${index}.weight`} size="small" type="number" required label={t('marketing.websiteCampaigns.variant.weight')} slotProps={{ htmlInput: { min: 1, max: 100, inputMode: 'numeric' } }} />
        </Box>
        {isControl ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.websiteCampaigns.variant.control')}
          </Typography>
        ) : (
          <VariantOverrides index={index} registry={registry} />
        )}
      </Stack>
    </Paper>
  );
}
