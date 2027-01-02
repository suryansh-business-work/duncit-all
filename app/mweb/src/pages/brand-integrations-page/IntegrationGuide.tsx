import { useState } from 'react';
import { Alert, Box, ButtonBase, Collapse, Stack, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { courierWebhookUrl, integrationGuide, type IntegrationProvider } from '@duncit/forms/schemas';
import { parseApiError } from '@duncit/utils';
import { urlConfigs } from '../../config/url-configs';
import { useTranslation } from '../../i18n/useTranslation';

/** How to connect a provider, step by step, with its links (and ShipRocket's webhook URL). Native twin: IntegrationGuide. */
export default function IntegrationGuide({ provider, defaultExpanded }: Readonly<{ provider: IntegrationProvider; defaultExpanded: boolean }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultExpanded);
  const [copied, setCopied] = useState<{ ok: boolean; text: string } | null>(null);
  const guide = integrationGuide(t, provider);
  const id = `integration-guide-${provider.toLowerCase()}`;
  const newTab = t('partners.brandWizard.integration.opensInNewTab');
  const webhookUrl = provider === 'SHIPROCKET' ? courierWebhookUrl(urlConfigs.apiBaseUrl) : null;

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied({ ok: true, text: t('partners.brandWizard.integration.copied') });
    } catch (err) {
      setCopied({ ok: false, text: parseApiError(err, t('mweb.brandOrders.actionFailed')) });
    }
  };

  return (
    <Box data-testid={id}>
      <ButtonBase
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        sx={{ width: '100%', minHeight: 44, gap: 1.5, textAlign: 'left', borderRadius: 1, color: 'primary.main' }}
        data-testid={`${id}-toggle`}
      >
        <HelpOutlineRoundedIcon fontSize="small" />
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>{t('partners.brandWizard.integration.guideTitle')}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('partners.integrations.guideSubtitle')}</Typography>
        </Stack>
        {open ? <ExpandLessRoundedIcon fontSize="small" /> : <ExpandMoreRoundedIcon fontSize="small" />}
      </ButtonBase>
      <Collapse in={open} unmountOnExit>
        <Stack id={`${id}-body`} spacing={1.25} sx={{ pt: 1.25 }} data-testid={`${id}-body`}>
          <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
            {guide.steps.map((step) => (
              <Typography key={step} component="li" variant="body2">{step}</Typography>
            ))}
          </Box>
          {webhookUrl && (
            <Stack spacing={0.5}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('partners.brandWizard.integration.webhookUrl')}</Typography>
              <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" sx={{ flex: 1, wordBreak: 'break-all' }} data-testid={`${id}-webhook`}>{webhookUrl}</Typography>
                <DuncitButton
                  size="small"
                  startIcon={<ContentCopyRoundedIcon />}
                  onClick={() => fireAndForget(copy(webhookUrl), logs.mWeb, 'BrandIntegrationsPage', 'IntegrationGuide')}
                  data-testid={`${id}-copy`}
                >
                  {t('partners.brandWizard.integration.copy')}
                </DuncitButton>
              </Stack>
              {copied && (
                <Alert severity={copied.ok ? 'success' : 'error'} role={copied.ok ? 'status' : 'alert'} data-testid={`${id}-copied`}>
                  {copied.text}
                </Alert>
              )}
            </Stack>
          )}
          <Stack sx={{ alignItems: 'center', gap: 0.5 }}>
            {guide.links.map((link) => (
              <DuncitButton
                key={link.key}
                component="a"
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${link.label} (${newTab})`}
                variant="text"
                size="small"
                startIcon={<OpenInNewRoundedIcon />}
                data-testid={`${id}-${link.key}`}
              >
                {link.label}
              </DuncitButton>
            ))}
          </Stack>
        </Stack>
      </Collapse>
    </Box>
  );
}
