import { useState } from 'react';
import { useFormState } from 'react-hook-form';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import PodAccordion from '../../components/pod-details/PodAccordion';
import { useTranslation } from '../../i18n/useTranslation';
import BillingFields, { type BillingFieldsProps } from './BillingFields';
import { BILLING_ERROR_KEYS } from './detailFields';

/**
 * Billing address accordion (default expanded). The accordion header turns red
 * and stays open whenever any billing field fails validation.
 */
export default function BillingAddressSection(props: Readonly<BillingFieldsProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const { errors } = useFormState({ control: props.control });
  const hasError = BILLING_ERROR_KEYS.some((key) => !!errors[key]);

  return (
    <PodAccordion
      id="billing-address"
      title={t('mweb.checkout.billingAddress')}
      icon={<HomeOutlinedIcon fontSize="small" />}
      expanded={open || hasError}
      onChange={setOpen}
      error={hasError}
    >
      <BillingFields {...props} />
    </PodAccordion>
  );
}
