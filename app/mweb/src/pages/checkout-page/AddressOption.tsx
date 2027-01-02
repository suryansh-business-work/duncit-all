import { Box, ButtonBase, Typography } from '@mui/material';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { radii, spacing } from '@duncit/auth-tokens';
import { deliveryAddressLine } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { UserAddress } from '../account-page/address-book-form';

interface Props {
  address: UserAddress;
  checked: boolean;
  onSelect: () => void;
  testId: string;
}

/** One saved address as a pickable card: its label over its line. */
export default function AddressOption({ address, checked, onSelect, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const Radio = checked ? RadioButtonCheckedIcon : RadioButtonUncheckedIcon;
  const label = address.is_default ? `${address.label} ${t('mweb.checkout.addressDefault')}` : address.label;

  return (
    <ButtonBase
      data-testid={testId}
      aria-pressed={checked}
      onClick={onSelect}
      sx={(theme) => ({
        width: '100%',
        gap: `${spacing.md}px`,
        p: `${spacing.md}px`,
        justifyContent: 'flex-start',
        textAlign: 'left',
        fontFamily: 'inherit',
        border: '2px solid',
        borderColor: checked ? 'primary.main' : 'divider',
        borderRadius: `${radii.lg}px`,
        '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      <Radio aria-hidden fontSize="small" />
      <Box component="span" sx={{ minWidth: 0 }}>
        <Typography component="span" variant="body2" sx={{ display: 'block', fontWeight: 600 }}>
          {label}
        </Typography>
        <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
          {deliveryAddressLine(address)}
        </Typography>
      </Box>
    </ButtonBase>
  );
}
