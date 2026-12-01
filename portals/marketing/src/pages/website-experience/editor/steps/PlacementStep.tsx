import { useMemo, useState, type ReactNode } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import WidgetsOutlinedIcon from '@mui/icons-material/WidgetsOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { LIMITS } from '../../component-form';
import { chosenSites, componentsFor } from '../../registry';
import type { ComponentDef, ExperienceFormValues, Registry, SiteDef } from '../../types';
import { newComponent } from '../../values';
import { componentNames } from '../component-names';
import AddComponentDialog from './AddComponentDialog';
import ComponentRow, { type RowActions } from './ComponentRow';

interface Props {
  registry: Registry;
  sites: readonly SiteDef[];
  /** What the whole record is kept to, above its components. */
  children?: ReactNode;
}

/** The components of the record: which ones, whether they are on, where they go and on which pages. */
export default function PlacementStep({ registry, sites, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const { control, getValues, getFieldState, formState } = useFormContext<ExperienceFormValues>();
  const { fields, append, insert, move, remove } = useFieldArray({ control, name: 'components', keyName: 'key' });
  const components = useWatch({ control, name: 'components' });
  const picked = useWatch({ control, name: 'sites' });
  const chosen = useMemo(() => chosenSites(sites, picked), [picked, sites]);
  const names = componentNames(components, t);
  const hasPage = components.some(({ placement }) => placement === 'PAGE');
  const offered = componentsFor(registry, chosen).filter((def) => !hasPage || def.layer !== 'PAGE');
  const { error } = getFieldState('components', formState);
  const message = error?.root?.message;

  const add = (def: ComponentDef) => {
    append(newComponent(def, chosen), { shouldFocus: false });
    setAdding(false);
  };
  const askRemove = async (index: number) => {
    const { id } = getValues(`components.${index}`);
    const yes = await confirm({
      title: t('marketing.websiteExperience.removeTitle', { vars: { name: names[id] } }),
      message: t('marketing.websiteExperience.removeText'),
      confirmLabel: t('marketing.websiteExperience.removeComponent'),
      destructive: true,
    });
    if (yes) remove(index);
  };
  const actions: RowActions = {
    move,
    duplicate: (index) => insert(index + 1, { ...structuredClone(getValues(`components.${index}`)), id: crypto.randomUUID() }, { shouldFocus: false }),
    remove: (index) => fireAndForget(askRemove(index), logs.portal.marketing, 'website-experience', 'remove-component'),
  };
  const addButton = (
    <DuncitButton variant="outlined" startIcon={<AddIcon />} onClick={() => setAdding(true)} disabled={components.length >= LIMITS.components} data-testid="add-component">
      {t('marketing.websiteExperience.addComponent')}
    </DuncitButton>
  );

  return (
    <Stack spacing={2}>
      {children}
      {message && <Alert severity="error">{message}</Alert>}
      {picked.length === 0 && <Alert severity="info">{t('marketing.websiteExperience.pickSitesFirst')}</Alert>}
      {fields.map((field, index) => {
        const def = registry.get(field.type);
        const component = components[index];
        return def && component && <ComponentRow key={field.key} index={index} count={fields.length} def={def} name={names[component.id]} placement={component.placement} sites={chosen} actions={actions} />;
      })}
      {fields.length === 0 ? <EmptyState compact icon={<WidgetsOutlinedIcon />} title={t('marketing.websiteExperience.noComponents')} body={t('marketing.websiteExperience.noComponentsText')} action={addButton} /> : <Stack direction="row">{addButton}</Stack>}
      <AddComponentDialog open={adding} components={offered} onPick={add} onClose={() => setAdding(false)} />
    </Stack>
  );
}
