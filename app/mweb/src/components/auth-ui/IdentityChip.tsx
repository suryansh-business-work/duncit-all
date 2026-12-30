import { Link, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** The address or number the step is about. */
  value: string;
  onChange: () => void;
}

/** Who this step is signing in, with the way back to change it. */
export default function IdentityChip({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      data-testid="identity-chip"
      direction="row"
      spacing={1}
      sx={{
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: 'action.selected',
        borderRadius: `${radii.pill}px`,
        px: 2,
        py: 1,
      }}
    >
      <Typography variant="body2" noWrap sx={{ fontWeight: 700, minWidth: 0 }}>
        {value}
      </Typography>
      <Link
        data-testid="identity-change"
        component="button"
        type="button"
        onClick={onChange}
        underline="hover"
        variant="body2"
        sx={{ fontWeight: 700, minHeight: 32 }}
      >
        {t('mweb.quickAuth.change')}
      </Link>
    </Stack>
  );
}
