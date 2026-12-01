import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { CodeBlock } from '@duncit/ui';
import { notify } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { integrationsPath } from '../../../lib/routes';
import type { SocialPlatform } from '../queries';
import { GUIDE_HOW, guideNeeds } from './guide-copy';
import { buildSetupPrompt } from './guide-prompt';
import type { SocialSetupGuide } from './setupGuide.queries';

interface Props {
  platform: SocialPlatform;
  guide: SocialSetupGuide;
}

function GuideList({ title, keys, ordered }: Readonly<{ title: string; keys: readonly string[]; ordered: boolean }>) {
  const { t } = useTranslation();
  return (
    <div>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      <Box component={ordered ? 'ol' : 'ul'} sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
        {keys.map((key) => (
          <Typography key={key} component="li" variant="body2">
            {t(key)}
          </Typography>
        ))}
      </Box>
    </div>
  );
}

/** The guide as read: how to use the prompt, what to have ready, and the prompt itself to copy. */
export default function GuideBody({ platform, guide }: Readonly<Props>) {
  const { t } = useTranslation();
  const prompt = useMemo(
    () => buildSetupPrompt({ t, platform, guide, origin: globalThis.location.origin }),
    [t, platform, guide],
  );

  const copy = async () => {
    const copied = await copyToClipboard(prompt);
    notify(t(copied ? 'marketing.socialGuide.copied' : 'marketing.socialGuide.copyFailed'), copied ? 'success' : 'error');
  };

  return (
    <Stack spacing={2} data-testid={`social-guide-${platform.toLowerCase()}`}>
      <GuideList title={t('marketing.socialGuide.howTitle')} keys={GUIDE_HOW} ordered />
      <GuideList title={t('marketing.socialGuide.beforeTitle')} keys={guideNeeds(platform)} ordered={false} />
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <DuncitButton size="small" variant="contained" startIcon={<ContentCopyIcon />} onClick={copy} data-testid="social-guide-copy">
          {t('marketing.socialGuide.copy')}
        </DuncitButton>
        <DuncitButton
          size="small"
          variant="outlined"
          startIcon={<OpenInNewIcon />}
          href={guide.console_url}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="social-guide-console"
        >
          {t('marketing.socialGuide.openConsole')}
        </DuncitButton>
        <DuncitButton
          size="small"
          variant="outlined"
          component={RouterLink}
          to={integrationsPath(guide.category)}
          data-testid="social-guide-integrations"
        >
          {t('marketing.socialGuide.openIntegrations')}
        </DuncitButton>
      </Stack>
      <Typography variant="subtitle2" component="h3">
        {t('marketing.socialGuide.promptTitle')}
      </Typography>
      <div data-testid="social-guide-prompt">
        <CodeBlock code={prompt} />
      </div>
    </Stack>
  );
}
