import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress } from '@mui/material';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import { DuncitButton } from '@duncit/buttons';
import { DetailsDrawer } from '@duncit/ui';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { CONNECT_PROVIDERS, PLATFORM_LABEL } from '../copy';
import type { SocialPlatform } from '../queries';
import GuideBody from './GuideBody';
import { SOCIAL_SETUP_GUIDE, type SocialSetupGuideData } from './setupGuide.queries';

/**
 * A platform's Setup guide: the button at the foot of its card, and the
 * sidebar it opens with the prompt that has Claude Cowork set the platform's
 * own app up. Nothing is read until it is opened.
 */
export default function SetupGuide({ platform }: Readonly<{ platform: SocialPlatform }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data, loading, error, refetch } = useQuery<SocialSetupGuideData>(SOCIAL_SETUP_GUIDE, {
    variables: { provider: CONNECT_PROVIDERS[platform][0] },
    skip: !open,
    fetchPolicy: 'cache-and-network',
  });
  const network = t(PLATFORM_LABEL[platform]);
  const guide = data?.socialSetupGuide;

  const retry = async () => {
    try {
      await refetch();
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return (
    <>
      <DuncitButton
        size="small"
        startIcon={<MenuBookOutlinedIcon />}
        aria-haspopup="dialog"
        aria-label={t('marketing.socialGuide.openOf', { vars: { network } })}
        onClick={() => setOpen(true)}
        data-testid={`social-guide-open-${platform.toLowerCase()}`}
      >
        {t('marketing.socialGuide.open')}
      </DuncitButton>
      <DetailsDrawer
        open={open}
        title={t('marketing.socialGuide.title', { vars: { network } })}
        subtitle={t('marketing.socialGuide.subtitle')}
        closeLabel={t('marketing.socialGuide.close')}
        onClose={() => setOpen(false)}
      >
        {loading && !guide && <LinearProgress aria-label={t('marketing.socialGuide.title', { vars: { network } })} />}
        {error && !guide && (
          <Alert
            severity="error"
            action={
              <DuncitButton size="small" color="inherit" onClick={retry} data-testid="social-guide-retry">
                {t('marketing.socialGuide.retry')}
              </DuncitButton>
            }
          >
            {t('marketing.socialGuide.loadFailed', { vars: { reason: parseApiError(error) } })}
          </Alert>
        )}
        {guide && <GuideBody platform={platform} guide={guide} />}
      </DetailsDrawer>
    </>
  );
}
