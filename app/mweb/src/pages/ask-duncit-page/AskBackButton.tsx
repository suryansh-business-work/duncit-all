import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { ASK_ROUND_SX } from './askSurface';

export default function AskBackButton({ onClick }: Readonly<{ onClick: () => void }>) {
  const { t } = useTranslation();
  return (
    <DuncitRoundButton tone="paper" data-testid="ask-duncit-back" aria-label={t('mweb.common.back')} onClick={onClick} sx={ASK_ROUND_SX}>
      <ArrowBackIcon />
    </DuncitRoundButton>
  );
}
