import { useMemo } from 'react';
import { useController, type Control } from 'react-hook-form';
import { Chip, Stack, Typography } from '@mui/material';
import { addOwnEntry, optionKey, ownOptionListView, toggleOption, type OwnOptionLimits } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';
import { OwnEntryForm } from './own-entry-form';

export interface AmenityValues {
  amenities: string[];
  facilities: string[];
  security: string[];
}

export interface AmenityGroupDef {
  name: 'amenities' | 'facilities' | 'security';
  label: string;
  hint: string;
  /** The catalogue's options — the server's, never typed into the app. */
  options: readonly string[];
}

interface Props {
  control: Control<AmenityValues>;
  group: AmenityGroupDef;
  search: string;
  limits: OwnOptionLimits;
}

/**
 * One list (Amenities, Facilities or Venue Security): the catalogue's options,
 * then the venue's own entries (removable), then "+" in the same row — all narrowed by the
 * page's one search. The native app's and the Partner app's AmenityGroup.
 */
export default function AmenityGroup({ control, group, search, limits }: Readonly<Props>) {
  const { field } = useController({ control, name: group.name });
  const { value, onChange } = field;
  const { t } = useTranslation();
  const view = useMemo(() => ownOptionListView(value, group.options, search, limits.limit), [value, group.options, search, limits.limit]);
  const { taken, options, ownShown, term } = view;
  const labelId = `amenity-group-${group.name}-label`;

  return (
    <Stack spacing={1} data-testid={`amenity-group-${group.name}`}>
      <Typography variant="subtitle1" component="h3" id={labelId} sx={{ fontWeight: 700 }}>
        {group.label}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {group.hint}
      </Typography>
      <Stack direction="row" role="group" aria-labelledby={labelId} sx={{ flexWrap: 'wrap', gap: 1 }}>
        {options.map((option) => {
          const selected = taken.has(optionKey(option));
          return (
            <Chip
              key={option}
              role="checkbox"
              aria-checked={selected}
              label={option}
              color={selected ? 'primary' : 'default'}
              variant={selected ? 'filled' : 'outlined'}
              onClick={() => onChange(toggleOption(value, option))}
              data-testid={`amenity-${group.name}-${option}`}
            />
          );
        })}
        {ownShown.map((entry) => (
          <Chip
            key={entry}
            label={entry}
            color="primary"
            onDelete={() => onChange(value.filter((item) => item !== entry))}
            aria-label={t('partners.registerVenuePage.removeOwnEntry', { vars: { entry } })}
            data-testid={`amenity-${group.name}-own-${entry}`}
          />
        ))}
        {view.canAdd && (
          <OwnEntryForm
            groupLabel={group.label}
            maxLength={limits.maxLength}
            taken={taken}
            initial={term}
            onAdd={(entry) => onChange(addOwnEntry(value, group.options, entry))}
            testId={`amenity-${group.name}-add`}
          />
        )}
      </Stack>
      {!view.canAdd && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid={`amenity-${group.name}-limit`}>
          {t('partners.registerVenuePage.ownEntryLimitReached', { vars: { limit: limits.limit } })}
        </Typography>
      )}
      {view.nothingMatches && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }} data-testid={`amenity-${group.name}-no-match`}>
          {t('partners.registerVenuePage.amenitySearchNoMatch', { vars: { term } })}
        </Typography>
      )}
    </Stack>
  );
}
