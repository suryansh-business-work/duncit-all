import { Card, Chip, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitRoundButton } from '@duncit/buttons';
import type { UserAddress } from '../address-book-form';
import { useTranslation } from '../../../i18n/useTranslation';

const oneLine = (a: UserAddress) =>
  [a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(', ');

/** The tonal "Default" pill on the address marked default. */
const DEFAULT_CHIP_SX = {
  height: 22,
  fontSize: 11,
  fontWeight: 600,
  color: 'accent.main',
  bgcolor: (theme: Theme) => alpha(theme.palette.primary.main, 0.12),
} as const;

const ROW_ACTION_SX = { color: 'text.secondary' } as const;

interface Props {
  address: UserAddress;
  onEdit: () => void;
  onDelete: () => void;
}

/** One saved address: its label and actions, who receives there, and where.
 * Native twin: components/account/AddressCard. */
export default function AddressCard({ address, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const receiver = [address.name, address.phone].filter(Boolean).join(' · ');

  return (
    <Card data-testid={`address-book-row-${address.id}`} sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
          <Typography component="h2" sx={{ fontSize: '0.95rem', fontWeight: 600 }} noWrap>
            {address.label}
          </Typography>
          {address.is_default && <Chip size="small" label={t('mweb.account.default')} sx={DEFAULT_CHIP_SX} />}
        </Stack>
        <DuncitRoundButton
          data-testid={`address-edit-${address.id}`}
          tone="surface"
          aria-label={t('mweb.addressBook.editNamed', { vars: { label: address.label } })}
          onClick={onEdit}
          sx={ROW_ACTION_SX}
        >
          <EditOutlinedIcon />
        </DuncitRoundButton>
        <DuncitRoundButton
          data-testid={`address-delete-${address.id}`}
          tone="surface"
          aria-label={t('mweb.addressBook.deleteNamed', { vars: { label: address.label } })}
          onClick={onDelete}
          sx={ROW_ACTION_SX}
        >
          <DeleteOutlineIcon />
        </DuncitRoundButton>
      </Stack>
      {receiver && (
        <Typography data-testid={`address-receiver-${address.id}`} variant="body2" sx={{ mt: 0.5 }}>
          {receiver}
        </Typography>
      )}
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
        {oneLine(address)}
      </Typography>
    </Card>
  );
}
