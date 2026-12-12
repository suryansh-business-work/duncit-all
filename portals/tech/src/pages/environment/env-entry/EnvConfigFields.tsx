import { useEffect, useRef, type ReactNode } from 'react';
import { Stack } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import { useFormState, type Control } from 'react-hook-form';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import type { EnvFieldDef } from '../queries';
import type { EnvEntryFormValues } from './env-entry.types';

/** Its own query key: the Environment page's strip already holds ?selectedtab=. */
export const APP_TAB_PARAM = 'selectedtab_envapp';
const ID_PREFIX = 'env-app';

interface Props {
  fields: readonly EnvFieldDef[];
  control: Control<EnvEntryFormValues>;
  renderField: (field: EnvFieldDef) => ReactNode;
}

/**
 * A category's config fields: the ones every app shares first, then one tab
 * per app for the fields that belong to a single app (env-registry.json's
 * `tab`), in registry order. A category without app fields shows no tabs.
 */
export default function EnvConfigFields({ fields, control, renderField }: Readonly<Props>) {
  const shared = fields.filter((field) => !field.tab);
  const perApp = fields.filter((field) => field.tab);
  return (
    <>
      {shared.map(renderField)}
      {perApp.length > 0 && <AppTabs fields={perApp} control={control} renderField={renderField} />}
    </>
  );
}

function AppTabs({ fields, control, renderField }: Readonly<Props>) {
  const { t } = useTranslation();
  const { errors, submitCount } = useFormState({ control, name: 'config' });
  const names = [...new Set(fields.map((field) => String(field.tab)))];
  const failing = (tab: string) => fields.some((field) => field.tab === tab && errors.config?.[field.name]);
  const items: DuncitTabItem<string>[] = names.map((tab) =>
    failing(tab)
      ? { value: tab, label: tab, iconPosition: 'end' as const, icon: <ErrorOutlineIcon color="error" fontSize="small" titleAccess={t('tech.environment.appTabError')} /> }
      : { value: tab, label: tab }
  );
  const tabs = useTabParam<string>({ items, fallback: names[0], param: APP_TAB_PARAM });

  // A save stopped by a field on another tab opens that tab, so the error is in view.
  // Once per save, and only after that save's errors are in.
  const handledSubmit = useRef(0);
  useEffect(() => {
    if (submitCount === handledSubmit.current) return;
    const first = names.find(failing);
    if (!first) return;
    handledSubmit.current = submitCount;
    if (!failing(tabs.value)) tabs.onChange(first);
  });

  return (
    <Stack spacing={1.5}>
      <DuncitTabs
        {...tabs}
        idPrefix={ID_PREFIX}
        variant="scrollable"
        allowScrollButtonsMobile
        searchable={false}
        aria-label={t('tech.environment.appTabsLabel')}
      />
      <Stack spacing={1.5} {...tabPanelProps(ID_PREFIX, tabs.value)}>
        {fields.filter((field) => field.tab === tabs.value).map(renderField)}
      </Stack>
    </Stack>
  );
}
