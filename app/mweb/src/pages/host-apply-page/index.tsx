import { useNavigate } from 'react-router';
import { Box } from '@mui/material';
import { HostApplyFlow } from '@duncit/earn';
import AuthLogo from '../../components/AuthLogo';
import { notifyError } from '../../components/notify';
import { RISE_IN_SX } from '../../components/motion/riseChildren';
import { useTranslation } from '../../i18n/useTranslation';
import PinnedActionPage from '../../components/PinnedActionPage';
import { scrollPageTo } from '../../app/pageScroll';

/** Each step (and survey section) opens at the top, like a new page. */
const scrollToTop = () => scrollPageTo(0);

/**
 * Host multi-category application: an APPROVED host picks another Super → Category
 * → Sub, answers that category's survey (skipped when none), and submits a Host
 * Request. The flow is @duncit/earn's HostApplyFlow — the same one the Partners
 * portal renders — and mWeb only says where Back / Okay go (Host Studio), how an
 * error is shown and how the page scrolls.
 */
export default function HostApplyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The shared flow pads itself; the page already sits in the screen gutter.
  return (
    <Box sx={{ mx: { xs: -1.5, sm: -2 }, mt: { xs: -1.5, sm: -2 }, ...RISE_IN_SX }}>
      {/* The step's main action floats above the bottom nav; the flow draws its levels as pills. */}
      <PinnedActionPage>
        <HostApplyFlow
          t={t}
          logo={<AuthLogo />}
          onExit={() => navigate('/host/pods')}
          onError={notifyError}
          onStepChange={scrollToTop}
        />
      </PinnedActionPage>
    </Box>
  );
}
