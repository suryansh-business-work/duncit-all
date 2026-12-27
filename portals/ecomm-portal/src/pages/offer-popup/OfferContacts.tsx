import { useCallback, useMemo, useState } from 'react';
import { MenuItem, TextField } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { actionsColumn, dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import StoreTable from '../../components/StoreTable';
import { useRowDelete, useTableRefresh } from '../../components/useTableActions';
import { DELETE_OFFER_CONTACT, OFFER_CONTACTS_TABLE, type OfferContact } from '../../queries/offer-popup';

const CHANNELS = { '': 'ecommPortal.offerPopup.everyone', WHATSAPP: 'ecommPortal.offerPopup.whatsappYes', EMAIL: 'ecommPortal.offerPopup.emailYes' };

/** Who asked for the code, and which offers each agreed to. No date means no: do not write to them there. */
export default function OfferContacts() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { refetchRef, run } = useTableRefresh();
  const removeRow = useRowDelete(DELETE_OFFER_CONTACT, run);
  const [agreed, setAgreed] = useState('');
  const onDelete = useCallback((row: OfferContact) => removeRow(row.id, row.name), [removeRow]);
  const columns = useMemo<DuncitColumn<OfferContact>[]>(() => {
    const answer = (iso?: string | null) => (iso ? t('ecommPortal.offerPopup.yesOn', { vars: { date: formatDate(iso) } }) : t('ecommPortal.offerPopup.no'));
    return [
      { field: 'name', headerName: t('shell.common.name'), type: 'text', minWidth: 160, flex: 1 },
      { field: 'contact', headerName: t('ecommPortal.offerPopup.contact'), type: 'text', minWidth: 200, flex: 1, sortable: false, filterable: false, valueGetter: (row) => row.email || row.phone },
      { field: 'whatsapp', headerName: t('ecommPortal.offerPopup.whatsappYes'), type: 'text', width: 190, sortable: false, filterable: false, valueGetter: (row) => answer(row.whatsapp_agreed_at) },
      { field: 'email_offers', headerName: t('ecommPortal.offerPopup.emailYes'), type: 'text', width: 190, sortable: false, filterable: false, valueGetter: (row) => answer(row.email_agreed_at) },
      { field: 'words', headerName: t('ecommPortal.offerPopup.words'), type: 'text', minWidth: 220, hide: true, sortable: false, filterable: false, valueGetter: (row) => [row.whatsapp_text, row.email_text].filter(Boolean).join(' / ') || EM_DASH },
      { field: 'coupon_code', headerName: t('ecommPortal.coupons.code'), type: 'text', width: 140, sortable: false, filterable: false },
      dateColumn<OfferContact>({ headerName: t('ecommPortal.offerPopup.asked'), hide: false, width: 150, filterable: false }),
      actionsColumn<OfferContact>({ onDelete, delete: { ariaLabel: (row) => t('shell.a11y.deleteNamed', { vars: { name: row.name } }) } }),
    ];
  }, [t, formatDate, onDelete]);
  const filter = (
    <TextField select size="small" label={t('ecommPortal.offerPopup.show')} value={agreed} onChange={(event) => setAgreed(event.target.value)} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ minWidth: 200 }}>
      {Object.entries(CHANNELS).map(([value, key]) => (
        <MenuItem key={value} value={value}>
          {t(key)}
        </MenuItem>
      ))}
    </TextField>
  );
  return (
    <StoreTable<OfferContact>
      tableId="ecomm-offer-contacts"
      query={OFFER_CONTACTS_TABLE}
      resultKey="storeOfferContactsTable"
      columns={columns}
      ariaLabel={t('ecommPortal.offerPopup.contacts')}
      emptyText={t('ecommPortal.offerPopup.empty')}
      searchPlaceholder={t('ecommPortal.offerPopup.search')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      extraVariables={{ agreed: agreed || null }}
      toolbarActions={filter}
      refetchRef={refetchRef}
    />
  );
}
