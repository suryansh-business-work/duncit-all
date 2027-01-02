import type { ReactNode } from 'react';
import { get, useFormState, useWatch, type FieldValues, type Path } from 'react-hook-form';
import { Box } from '@mui/material';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import { useTranslation } from '@duncit/app-settings';
import { parseFoodTables, type VenueFoodLicences } from '@duncit/utils';
import FoodSectionRow from './FoodSectionRow';
import { orderingPath, type FoodControlProps } from './food-paths';

interface Props<T extends FieldValues, TOut> extends FoodControlProps<T, TOut> {
  idPrefix: string;
  licences: ReactNode;
  ordering: ReactNode;
  tables: ReactNode;
}

/** Food Settings as a list: licences, ordering and tables, each saying where it stands. */
export default function FoodSettingsRows<T extends FieldValues, TOut = T>({
  control,
  idPrefix,
  licences,
  ordering,
  tables,
}: Readonly<Props<T, TOut>>) {
  const { t } = useTranslation();
  const licenceValues: unknown = useWatch({ control, name: 'food_licences' as Path<T> });
  const held = licenceValues as Partial<VenueFoodLicences> | undefined;
  const ordersOn = useWatch({ control, name: orderingPath<T>('enabled') }) === true;
  const typed: unknown = useWatch({ control, name: 'food_tables' as Path<T> });
  const { errors } = useFormState({ control });
  const refused = (path: string) => Boolean(get(errors, path));
  const count = parseFoodTables(typeof typed === 'string' ? typed : '').length;
  const licenceNames = [
    held?.fssai_number ? t('venueFoodOwner.licences.fssaiDocument') : '',
    held?.liquor_licence_number ? t('venueFoodOwner.licences.liquorDocument') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const tableCount =
    count === 1 ? t('venueFoodOwner.tables.countOne') : t('venueFoodOwner.tables.countMany', { vars: { count } });

  return (
    <Box data-testid={`${idPrefix}-food-rows`}>
      <FoodSectionRow
        testId={`${idPrefix}-food-row-licences`}
        icon={<VerifiedOutlinedIcon color="primary" aria-hidden />}
        title={t('venueFoodOwner.licences.title')}
        summary={licenceNames}
        invalid={refused('food_licences')}
      >
        {licences}
      </FoodSectionRow>
      <FoodSectionRow
        testId={`${idPrefix}-food-row-ordering`}
        icon={<PaymentsOutlinedIcon color="primary" aria-hidden />}
        title={t('venueFoodOwner.menu.orderingTitle')}
        summary={t(ordersOn ? 'venueFoodOwner.menu.orderingOn' : 'venueFoodOwner.menu.orderingOff')}
        invalid={refused('food_ordering') || refused('gstin')}
      >
        {ordering}
      </FoodSectionRow>
      <FoodSectionRow
        testId={`${idPrefix}-food-row-tables`}
        icon={<QrCode2Icon color="primary" aria-hidden />}
        title={t('venueFoodOwner.tables.title')}
        summary={tableCount}
        invalid={refused('food_tables')}
      >
        {tables}
      </FoodSectionRow>
    </Box>
  );
}
