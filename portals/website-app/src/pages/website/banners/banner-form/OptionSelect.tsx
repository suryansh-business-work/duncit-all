import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import { MenuItem, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { BannerValues } from './banner.types';

type SelectName = 'theme' | 'icon' | 'animation' | 'marquee_speed' | 'marquee_direction' | 'position' | 'style';

interface Props<T extends string> {
  control: Control<BannerValues>;
  name: SelectName;
  label: string;
  options: readonly T[];
  /** The bundle group the option names live in, e.g. websiteApp.banners.theme. */
  copy: string;
  hint?: string;
  /** Drawn before an option's name. */
  adornment?: (value: T) => ReactNode;
}

/** A select over one of the banner's lists, each option named from the bundle. */
export default function OptionSelect<T extends string>({ control, name, label, options, copy, hint, adornment }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  return (
    <RhfTextField control={control} name={name} select label={label} hint={hint}>
      {options.map((value) => (
        <MenuItem key={value} value={value}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {adornment?.(value)}
            <span>{t(`${copy}.${value}`)}</span>
          </Stack>
        </MenuItem>
      ))}
    </RhfTextField>
  );
}
