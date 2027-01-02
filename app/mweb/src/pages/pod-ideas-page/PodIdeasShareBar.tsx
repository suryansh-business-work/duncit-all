import AddIcon from '@mui/icons-material/AddRounded';
import { DuncitButton } from '@duncit/buttons';
import PinnedBottomBar from '../../components/PinnedBottomBar';
import { useTranslation } from '../../i18n/useTranslation';

/** The page's one main action, pinned to the foot. Native twin: the bar on PodIdeasScreen. */
export default function PodIdeasShareBar({ onShare }: Readonly<{ onShare: () => void }>) {
  const { t } = useTranslation();
  return (
    <PinnedBottomBar testId="pod-ideas-share-bar">
      <DuncitButton variant="contained" size="large" fullWidth startIcon={<AddIcon />} onClick={onShare} data-testid="pod-ideas-add">
        {t('mweb.podIdeas.shareAnIdea')}
      </DuncitButton>
    </PinnedBottomBar>
  );
}
