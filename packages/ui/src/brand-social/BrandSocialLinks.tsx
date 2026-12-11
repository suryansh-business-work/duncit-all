import { IconButton, Stack, Tooltip, Typography, type SxProps, type Theme } from '@mui/material';
import { brandSocialLinkLabel, brandSocialTitle, brandSocialTooltip } from '@duncit/app-settings';
import { visibleBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { BRAND_SOCIAL_ICONS } from './icons';

export interface BrandSocialLinksProps {
  /** `brandSocialLinks` as the server answered it; null/undefined while it loads. */
  links: readonly Partial<BrandSocialLink>[] | null | undefined;
  /** Show "Follow Duncit" above the row. */
  showTitle?: boolean;
  /** `small` for dense chrome (a menu), `medium` for a page. */
  size?: 'small' | 'medium';
  /** Prefix for the test ids: `<testId>` and `<testId>-<PLATFORM>`. */
  testId?: string;
  sx?: SxProps<Theme>;
}

/**
 * Duncit's own profiles as a row of round icon links — Marketing → Social
 * Accounts → Profile Links decides which, and the words on hover.
 *
 * Each link is named by its network ("Instagram (opens in a new tab)"); the
 * hover text is Marketing's own sentence, so it DESCRIBES the link
 * (`describeChild`) rather than replacing that name. Nothing renders until
 * there is a link to show, so a loading or empty answer takes no space.
 */
export function BrandSocialLinks({ links, showTitle = false, size = 'medium', testId = 'brand-social-links', sx }: Readonly<BrandSocialLinksProps>) {
  const { t } = useTranslation();
  const shown = visibleBrandSocialLinks(links);
  if (shown.length === 0) return null;

  const titleId = `${testId}-title`;
  return (
    <Stack component="nav" spacing={1} aria-labelledby={showTitle ? titleId : undefined} aria-label={showTitle ? undefined : brandSocialTitle(t)} data-testid={testId} sx={sx}>
      {showTitle && (
        <Typography id={titleId} variant="subtitle2" component="h2">
          {brandSocialTitle(t)}
        </Typography>
      )}
      <Stack component="ul" direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, m: 0, p: 0, listStyle: 'none' }}>
        {shown.map((link) => {
          const Icon = BRAND_SOCIAL_ICONS[link.platform];
          return (
            <li key={link.platform}>
              <Tooltip describeChild title={brandSocialTooltip(t, link.platform, link.tooltip)}>
                <IconButton
                  component="a"
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  size={size}
                  aria-label={brandSocialLinkLabel(t, link.platform)}
                  data-testid={`${testId}-${link.platform}`}
                  sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', '&:hover': { color: 'primary.main', borderColor: 'primary.main' } }}
                >
                  <Icon fontSize={size === 'small' ? 'small' : 'medium'} aria-hidden focusable="false" />
                </IconButton>
              </Tooltip>
            </li>
          );
        })}
      </Stack>
    </Stack>
  );
}
