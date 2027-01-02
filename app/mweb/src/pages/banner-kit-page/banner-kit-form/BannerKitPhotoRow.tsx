import { Box, Stack } from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { radii } from '@duncit/auth-tokens';
import { DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../../i18n/useTranslation';
import { BANNER_KIT_LIMITS, type BannerKitControl, type BannerKitPhotoList } from './banner-kit.types';

interface Props {
  control: BannerKitControl;
  list: BannerKitPhotoList;
  index: number;
  url: string;
  /** How many photos the list holds — the last one cannot move down. */
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}

/** One photo of a kit list: its thumbnail, its caption, and moving or removing it. */
export default function BannerKitPhotoRow({ control, list, index, url, count, onMove, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const n = index + 1;
  const actions = [
    { key: 'up', label: t('shell.bannerKit.moveUp', { vars: { n } }), icon: <ArrowUpwardIcon fontSize="small" />, disabled: index === 0, run: () => onMove(index, index - 1) },
    { key: 'down', label: t('shell.bannerKit.moveDown', { vars: { n } }), icon: <ArrowDownwardIcon fontSize="small" />, disabled: n === count, run: () => onMove(index, n) },
    { key: 'remove', label: t('shell.bannerKit.removePhoto', { vars: { n } }), icon: <DeleteOutlineIcon fontSize="small" />, disabled: false, run: () => onRemove(index) },
  ];

  return (
    <Box component="li" data-testid={`banner-kit-${list}-row-${index}`} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
      <Box
        component="img"
        src={url}
        alt={t('shell.bannerKit.photoAlt', { vars: { n } })}
        sx={{ width: (theme) => theme.spacing(7), aspectRatio: '1', objectFit: 'cover', borderRadius: `${radii.xs}px`, flexShrink: 0 }}
      />
      <RhfTextField
        control={control}
        name={`${list}.${index}.caption`}
        label={t('shell.bannerKit.caption')}
        size="small"
        slotProps={{ htmlInput: { maxLength: BANNER_KIT_LIMITS.caption } }}
      />
      <Stack direction="row" sx={{ flexShrink: 0 }}>
        {actions.map((action) => (
          <DuncitIconButton
            key={action.key}
            size="small"
            aria-label={action.label}
            disabled={action.disabled}
            onClick={action.run}
            data-testid={`banner-kit-${list}-${action.key}-${index}`}
          >
            {action.icon}
          </DuncitIconButton>
        ))}
      </Stack>
    </Box>
  );
}
