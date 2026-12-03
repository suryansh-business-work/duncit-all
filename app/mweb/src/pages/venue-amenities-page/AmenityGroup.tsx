import { useMemo } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { matchesSearch, optionKey, ownEntriesOf, type OwnOptionLimits } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';
import { OwnEntryForm } from './own-entry-form';

export interface AmenityGroupDef {
  name: 'amenities' | 'facilities' | 'security';
  label: string;
  hint: string;
  /** The catalogue's options — the server's, never typed into the app. */
  options: readonly string[];
}

interface Props {
  group: AmenityGroupDef;
  value: string[];
  onChange: (next: string[]) => void;
  search: string;
  limits: OwnOptionLimits;
}

/**
 * One list (Amenities, Facilities or Venue Security): the catalogue's options,
 * then the venue's own entries (removable), then "+" — all narrowed by the
 * page's one search. The native app's and the Partner app's AmenityGroup.
 */
export default function AmenityGroup({ group, value, onChange, search, limits }: Readonly<Props>) {
  const { t } = useTranslation();
  const own = ownEntriesOf(value, group.options);
  const taken = useMemo(() => new Set(value.map(optionKey)), [value]);
  const options = group.options.filter((option) => matchesSearch(option, search));
  const ownShown = own.filter((entry) => matchesSearch(entry, search));
  const toggle = (option: string) =>
    onChange(
      taken.has(optionKey(option)) ? value.filter((item) => optionKey(item) !== optionKey(option)) : [...value, option],
    );
  // A typed name the catalogue already offers picks that option, in the catalogue's spelling.
  const add = (entry: string) =>
    onChange([...value, group.options.find((option) => optionKey(option) === optionKey(entry)) ?? entry]);
  const term = search.trim();
  const nothingMatches = term !== '' && options.length === 0 && ownShown.length === 0;
  const labelId = `amenity-group-${group.name}-label`;

  return (
    <Stack spacing={1} data-testid={`amenity-group-${group.name}`}>
      <Typography variant="subtitle2" component="h3" id={labelId} sx={{ fontWeight: 700 }}>
        {group.label}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {group.hint}
      </Typography>
      <Stack direction="row" role="group" aria-labelledby={labelId} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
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
              onClick={() => toggle(option)}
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
      </Stack>
      {own.length < limits.limit ? (
        <OwnEntryForm
          groupLabel={group.label}
          maxLength={limits.maxLength}
          taken={taken}
          initial={term}
          onAdd={add}
          testId={`amenity-${group.name}-add`}
        />
      ) : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid={`amenity-${group.name}-limit`}>
          {t('partners.registerVenuePage.ownEntryLimitReached', { vars: { limit: limits.limit } })}
        </Typography>
      )}
      {nothingMatches && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }} data-testid={`amenity-${group.name}-no-match`}>
          {t('partners.registerVenuePage.amenitySearchNoMatch', { vars: { term } })}
        </Typography>
      )}
    </Stack>
  );
}
