import { useState } from 'react';
import { Text, XStack } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { ChipsInput, type ChipsOption } from '@/components/ChipsInput';
import { DuncitButton } from '@/components/DuncitButton';
import type { WaRef } from '@/features/wa/types';
import {
  CONTACT_QUICK,
  type ContactFilters,
  type ContactQuickKey,
} from '@/features/whatsapp-generator/contactFilters';
import type { ContactFacetsState } from '@/features/whatsapp-generator/useContactFacets';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';

type Facet = { value: string; label: string; count: number };

const toOptions = (t: Translate, facets: readonly Facet[] | undefined): ChipsOption[] =>
  (facets ?? []).map(({ value, label, count }) => ({
    value,
    label: t('crmWaLeads.filter.valueCount', { vars: { label, count } }),
  }));

interface PickerProps {
  label: string;
  placeholder: string;
  facets: readonly Facet[] | undefined;
  value: WaRef | null;
  onChange: (value: WaRef | null) => void;
  testID: string;
}

/** One group or community, found by typing its name. */
function RefPicker({ label, placeholder, facets, value, onChange, testID }: Readonly<PickerProps>) {
  const { t } = useTranslation();
  const options = toOptions(t, facets);
  const known = value && !options.some((option) => option.value === value.jid);
  return (
    <ChipsInput
      label={label}
      placeholder={placeholder}
      value={value ? [value.jid] : []}
      options={known ? [...options, { value: value.jid, label: value.name }] : options}
      single
      onChange={([jid]) => {
        const facet = facets?.find((item) => item.value === jid);
        onChange(facet ? { jid: facet.value, name: facet.label } : null);
      }}
      testID={testID}
    />
  );
}

interface Props {
  filters: ContactFilters;
  facets: ContactFacetsState;
  onClose: () => void;
}

/** Which people the list shows: a group, a community and the portal's one-tap filters. */
export function ContactFiltersSheet({ filters, facets, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [values, setValues] = useState(filters.values);
  const toggle = (key: ContactQuickKey) =>
    setValues((now) => ({
      ...now,
      on: now.on.includes(key) ? now.on.filter((item) => item !== key) : [...now.on, key],
    }));
  return (
    <LeadListSheet open title={t('crmWaGen.filters.title')} onClose={onClose} testID="wa-filters">
      {facets.failed ? (
        <TabAlert tone="warning" testID="wa-filters-failed">
          {t('crmWaGen.filters.failed')}
        </TabAlert>
      ) : null}
      <RefPicker
        label={t('crmWaGen.filters.group')}
        placeholder={t('crmWaGen.filters.anyGroup')}
        facets={facets.facets?.groups}
        value={values.group}
        onChange={(group) => setValues((now) => ({ ...now, group }))}
        testID="wa-filter-group"
      />
      <RefPicker
        label={t('crmWaGen.filters.community')}
        placeholder={t('crmWaGen.filters.anyCommunity')}
        facets={facets.facets?.communities}
        value={values.community}
        onChange={(community) => setValues((now) => ({ ...now, community }))}
        testID="wa-filter-community"
      />
      <Text fontWeight="600">{t('crmWaGen.filters.title')}</Text>
      {CONTACT_QUICK.map((item) => (
        <CheckRow
          key={item.key}
          checked={values.on.includes(item.key)}
          onChange={() => toggle(item.key)}
          label={t(item.labelKey)}
          testID={`wa-filter-${item.key}`}
        />
      ))}
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('crmWaGen.filters.clear')}
          onPress={() => {
            filters.clear();
            onClose();
          }}
          variant="ghost"
          testID="wa-filters-clear"
        />
        <DuncitButton
          label={t('crmWaLeads.filter.apply')}
          onPress={() => {
            filters.setValues(values);
            onClose();
          }}
          testID="wa-filters-apply"
        />
      </XStack>
    </LeadListSheet>
  );
}
