import { useState } from 'react';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PodAccordion from '../../components/pod-details/PodAccordion';
import { useTranslation } from '../../i18n/useTranslation';
import GstFields, { type GstFieldsProps } from './GstFields';

/** GST details accordion (default collapsed). */
export default function GstSection(props: Readonly<GstFieldsProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <PodAccordion
      id="gst-details"
      title={t('mweb.checkout.gstDetails')}
      icon={<ReceiptLongIcon fontSize="small" />}
      expanded={open}
      onChange={setOpen}
    >
      <GstFields {...props} />
    </PodAccordion>
  );
}
