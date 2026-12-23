import { useMemo } from 'react';
import { Autocomplete, Chip, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { BannerSite } from '../queries';

interface Props {
  value: string[];
  /** The websites picked: their pages are offered. */
  sites: readonly string[];
  allSites: readonly BannerSite[];
  error?: string;
  onChange: (pages: string[]) => void;
}

const F = 'websiteApp.banners.form';

/** The pages a page banner shows on: the picked websites' pages, or a typed path or pattern. */
export default function PagesField({ value, sites, allSites, error, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = useMemo(() => {
    const byPath = new Map<string, string>();
    for (const site of allSites) if (sites.includes(site.site)) for (const page of site.pages) if (!byPath.has(page.path)) byPath.set(page.path, page.label);
    return byPath;
  }, [allSites, sites]);
  const nameOf = (path: string) => (labels.has(path) ? `${labels.get(path)} (${path})` : path);

  return (
    <Autocomplete
      multiple
      freeSolo
      options={[...labels.keys()]}
      value={value}
      getOptionLabel={nameOf}
      onChange={(_event, pages) => onChange(pages.map((page) => page.trim()).filter(Boolean))}
      renderValue={(pages, getItemProps) => pages.map((page, index) => <Chip {...getItemProps({ index })} key={page} size="small" label={nameOf(page)} />)}
      renderInput={(params) => <TextField {...params} label={t(`${F}.pages`)} error={!!error} helperText={error ?? t(`${F}.pagesHint`)} />}
    />
  );
}
