import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from './i18n/useTranslation';
import { mergeSx } from './mergeSx';

export interface BackButtonProps {
  /** Button label, e.g. "Back to Venue Leads". */
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  sx?: SxProps<Theme>;
}

/** The small `← Back to X` text button placed above detail-page content. */
export function BackButton({ children, to, onClick, sx }: Readonly<BackButtonProps>) {
  if (to) {
    return (
      <DuncitButton
        component={RouterLink}
        to={to}
        size="small"
        startIcon={<ArrowBackIcon />}
        sx={sx}
        data-testid="back-button"
      >
        {children}
      </DuncitButton>
    );
  }
  return (
    <DuncitButton size="small" startIcon={<ArrowBackIcon />} onClick={onClick} sx={sx} data-testid="back-button">
      {children}
    </DuncitButton>
  );
}

export interface BackHeaderProps {
  title: ReactNode;
  /** Small line above the title. Strings render as overline; nodes render raw. */
  eyebrow?: ReactNode;
  /** Weight for a string eyebrow. Default 900. */
  eyebrowWeight?: number;
  /** Action slot: right of the title from `sm` up, below it on a phone. */
  actions?: ReactNode;
  onBack?: () => void;
  /** Router link target — alternative to onBack. */
  backTo?: string;
  /** Defaults to the shared `Back` copy in the reader's language. */
  backAriaLabel?: string;
  /** IconButton size. Default 'small'. */
  backSize?: 'small' | 'medium';
  /** IconButton sx (e.g. { bgcolor: 'action.hover' }). */
  backSx?: SxProps<Theme>;
  /** Default 'h5'. */
  titleVariant?: 'h4' | 'h5' | 'h6';
  titleWeight?: number;
  titleNoWrap?: boolean;
  titleSx?: SxProps<Theme>;
  sx?: SxProps<Theme>;
}

type BackIconProps = Pick<BackHeaderProps, 'onBack' | 'backTo' | 'backSize' | 'backSx'> & { ariaLabel: string };

function BackIcon({ onBack, backTo, backSize, backSx, ariaLabel }: Readonly<BackIconProps>) {
  if (backTo) {
    return (
      <DuncitIconButton
        size={backSize}
        component={RouterLink}
        to={backTo}
        aria-label={ariaLabel}
        sx={backSx}
        data-testid="back-header-back"
      >
        <ArrowBackIcon />
      </DuncitIconButton>
    );
  }
  return (
    <DuncitIconButton size={backSize} onClick={onBack} aria-label={ariaLabel} sx={backSx} data-testid="back-header-back">
      <ArrowBackIcon />
    </DuncitIconButton>
  );
}

function Eyebrow({ eyebrow, eyebrowWeight }: Readonly<Pick<BackHeaderProps, 'eyebrow' | 'eyebrowWeight'>>) {
  if (eyebrow == null) return null;
  if (typeof eyebrow === 'string' || typeof eyebrow === 'number') {
    return (
      <Typography
        variant="overline"
        sx={{
          color: "text.secondary",
          display: "block",
          fontWeight: eyebrowWeight ?? 900,
          lineHeight: 1.6
        }}>
        {eyebrow}
      </Typography>
    );
  }
  return <>{eyebrow}</>;
}

/**
 * Detail-page header: ArrowBack icon button + eyebrow/title block + an
 * optional action slot, right-aligned from `sm` up and below the title on a phone.
 */
export function BackHeader({
  title,
  eyebrow,
  eyebrowWeight,
  actions,
  onBack,
  backTo,
  backAriaLabel,
  backSize = 'small',
  backSx,
  titleVariant = 'h5',
  titleWeight,
  titleNoWrap,
  titleSx,
  sx,
}: Readonly<BackHeaderProps>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      data-testid="back-header"
      sx={mergeSx({
        alignItems: "center",
        // On a phone the actions take a line of their own under the title.
        flexWrap: { xs: "wrap", sm: "nowrap" }
      }, mergeSx({ gap: 1 }, sx))}>
      <BackIcon
        onBack={onBack}
        backTo={backTo}
        backSize={backSize}
        backSx={backSx}
        ariaLabel={backAriaLabel ?? t('ui.backHeader.back')}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Eyebrow eyebrow={eyebrow} eyebrowWeight={eyebrowWeight} />
        <Typography
          variant={titleVariant}
          component="h1"
          noWrap={titleNoWrap}
          data-testid="back-header-title"
          sx={[{
            fontWeight: titleWeight,
            overflowWrap: 'anywhere'
          }, ...(Array.isArray(titleSx) ? titleSx : [titleSx])]}>
          {title}
        </Typography>
      </Box>
      {actions != null && (
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            width: { xs: "100%", sm: "auto" },
            "&:empty": { display: "none" }
          }}>
          {actions}
        </Stack>
      )}
    </Stack>
  );
}
