import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import { useNavigate } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import PinnedBottomBar from '../../components/PinnedBottomBar';
import { useTranslation } from '../../i18n/useTranslation';

/** Primary "Start a conversation" action, pinned to the foot → real-time agent chat. */
export default function StartConversation() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <PinnedBottomBar testId="support-start-bar">
      <DuncitButton
        data-testid="support-start-chat"
        variant="contained"
        size="large"
        fullWidth
        startIcon={<ForumRoundedIcon />}
        onClick={() => navigate('/live-chat')}
        aria-label={t('mweb.common.startAConversationWithSupport')}
      >
        {t('mweb.common.startAConversation')}
      </DuncitButton>
    </PinnedBottomBar>
  );
}
