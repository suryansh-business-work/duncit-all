import { useNavigate } from 'react-router';
import { notifyError } from '@duncit/dialogs';
import { HostApplyFlow } from '@duncit/earn';
import { useTranslation } from '../../i18n';

/** The console's one scroller is the shell's `<main>`: a new step opens at its top. */
const scrollMainToTop = () => {
  const main = document.querySelector('main');
  if (main) main.scrollTop = 0;
};

/**
 * Host Options → Your Categories → "Host a new category": the same application
 * mWeb runs at /host/apply (pick a category, answer its survey, submit a Host
 * Request), rendered from @duncit/earn's HostApplyFlow so the steps, checks,
 * mutation and words match. Back and the success screen's Okay return to Your
 * Categories.
 */
export default function HostApplyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <HostApplyFlow
      t={t}
      onExit={() => navigate('/host/categories')}
      onError={notifyError}
      onStepChange={scrollMainToTop}
    />
  );
}
