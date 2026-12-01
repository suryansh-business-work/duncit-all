import { useMemo } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, TextField } from '@mui/material';
import { CRM_SERVICES_OFFERED, type CrmServiceOffered } from '../../api/data.gql';
import type { CrmServiceOffered as LeadService } from '../../api/crm.types';
import { useTranslation } from '@duncit/shell';
import { crmPickServices, crmServiceLabel, crmServiceTitles } from '@duncit/utils';
import { flagForKind, type ServiceTargetKind } from '../../config/serviceTargets';

interface Props {
  superName?: string;
  categoryName?: string;
  subName?: string;
  servicesName?: string;
  /** Restrict the catalogue to titles flagged for this lead kind. */
  appliesTo?: ServiceTargetKind;
}

/**
 * Dynamic "Services Offered" picker that auto-loads the catalogue titles for the
 * lead's chosen Super → Category → Sub (managed in CRM → Data → Services
 * Offered). Selecting titles writes them into the lead's `services_offered`
 * while preserving any custom name / description already captured.
 */
export default function ServicesOfferedPicker({
  superName = 'super_category_id',
  categoryName = 'category_ids',
  subName = 'sub_category_ids',
  servicesName = 'services_offered',
  appliesTo,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext();
  const superId = (useWatch({ control, name: superName }) as string) || '';
  const categoryIds = (useWatch({ control, name: categoryName }) as string[]) ?? [];
  const subIds = (useWatch({ control, name: subName }) as string[]) ?? [];
  const services = (useWatch({ control, name: servicesName }) as LeadService[]) ?? [];

  const { data, loading } = useQuery<{ crmServicesOffered: CrmServiceOffered[] }>(CRM_SERVICES_OFFERED, {
    variables: {
      filter: {
        super_category_id: superId,
        is_active: true,
        ...(appliesTo ? { [flagForKind(appliesTo)]: true } : {}),
      },
    },
    skip: !superId,
    fetchPolicy: 'cache-and-network',
  });

  // Narrow to the picked categories/sub-categories when any are chosen.
  const titles = useMemo(
    () => crmServiceTitles(data?.crmServicesOffered ?? [], categoryIds, subIds),
    [data, categoryIds, subIds],
  );

  // Chips are labelled by display name: a legacy "Other" row shows its custom
  // name, so several of them stay distinct and survive any change to the list.
  const selected = services.map(crmServiceLabel).filter(Boolean);

  if (!superId) {
    return (
      <TextField
        size="small"
        label={t('shell.nav.servicesOffered')}
        disabled
        fullWidth
        helperText={t('crm.forms.pickSuperCategoryForServices')}
      />
    );
  }

  return (
    <Autocomplete
      multiple
      freeSolo
      size="small"
      loading={loading}
      options={titles}
      value={selected}
      onChange={(_, picked) =>
        setValue(servicesName, crmPickServices(services, picked as string[]), { shouldDirty: true, shouldValidate: true })
      }
      renderInput={(p) => (
        <TextField
          {...p}
          label={t('shell.nav.servicesOffered')}
          placeholder={selected.length ? '' : t('crm.forms.servicesPickerPlaceholder')}
          helperText={
            titles.length === 0 && !loading
              ? t('crm.forms.servicesPickerEmpty')
              : t('crm.forms.servicesPickerHint')
          }
        />
      )}
    />
  );
}
