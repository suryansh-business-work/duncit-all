import { useState } from 'react';
import { Menu, MenuItem } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { GigCity } from './useGigCities';

interface Props {
  cities: readonly GigCity[];
  /** The picked city id, or null for every city. */
  value: string | null | undefined;
  onChange: (locationId: string | null) => void;
}

/** The board's city, as a chip inside the search bar. */
export default function GigCityPill({ cities, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // A city the list no longer offers (switched off since) reads as "All cities".
  const picked = cities.find((city) => city.id === value);
  const name = picked?.name ?? t('gigJobs.board.allCities');
  const choose = (locationId: string | null) => {
    setAnchor(null);
    onChange(locationId);
  };

  return (
    <>
      <DuncitButton
        data-testid="gig-filter-city"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-label={t('gigJobs.form.cityAria', { vars: { city: name } })}
        onClick={(event) => setAnchor(event.currentTarget)}
        startIcon={<PlaceOutlinedIcon />}
        endIcon={<KeyboardArrowDownRoundedIcon />}
        sx={{ borderRadius: 999, minHeight: 40, flexShrink: 0, maxWidth: '50%', bgcolor: 'action.hover', color: 'text.primary' }}
      >
        <span>{name}</span>
      </DuncitButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        <MenuItem selected={!picked} onClick={() => choose(null)}>
          {t('gigJobs.board.allCities')}
        </MenuItem>
        {cities.map((city) => (
          <MenuItem key={city.id} selected={city.id === value} onClick={() => choose(city.id)}>
            {city.name}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
