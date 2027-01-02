import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { DuncitIconButton } from '@duncit/buttons';
import { MEDIA_SCRIM } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/** Above the overlay copy, which sits at the foot of the hero. */
const ARROW_SX = {
  position: 'absolute',
  top: '30%',
  transform: 'translateY(-50%)',
  zIndex: 2,
  bgcolor: MEDIA_SCRIM.control,
  color: 'common.white',
  width: 40,
  height: 40,
  minHeight: 40,
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
  '&:hover': { bgcolor: MEDIA_SCRIM.text },
} as const;

/** react-slick hands each arrow its click handler. */
type ArrowProps = Readonly<{ onClick?: () => void }>;

export function PrevArrow({ onClick }: ArrowProps) {
  const { t } = useTranslation();
  return (
    <DuncitIconButton
      data-testid="pod-shop-slider-prev"
      size="small"
      onClick={onClick}
      aria-label={t('ui.scrollRail.previous')}
      sx={{ ...ARROW_SX, left: 12 }}
    >
      <ChevronLeftIcon />
    </DuncitIconButton>
  );
}

export function NextArrow({ onClick }: ArrowProps) {
  const { t } = useTranslation();
  return (
    <DuncitIconButton
      data-testid="pod-shop-slider-next"
      size="small"
      onClick={onClick}
      aria-label={t('ui.scrollRail.next')}
      sx={{ ...ARROW_SX, right: 12 }}
    >
      <ChevronRightIcon />
    </DuncitIconButton>
  );
}
