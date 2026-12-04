import { Link as RouterLink } from 'react-router';
import { Card, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { NavCountBadge, useTranslation, type NavBadge } from '@duncit/shell';
import { HelpTip } from '@duncit/ui';
import type { StudioMenuSection } from '@duncit/utils';
import { STUDIO_OPTION_ICONS } from './optionIcons';

interface Props {
  section: StudioMenuSection;
  /** Waiting work per option key — the same red counts the sidebar shows. */
  badges?: Readonly<Record<string, NavBadge | null | undefined>>;
}

/**
 * One group of a studio's All options page — the same group, in the same
 * order, the sidebar and the apps' Studio show. Each row: icon, title, its
 * one-line hint, a count when work waits, and an ⓘ with the longer
 * explanation beside the link (never inside it).
 */
export default function StudioOptionSection({ section, badges }: Readonly<Props>) {
  const { t } = useTranslation();
  const heading = section.labelKey ? t(section.labelKey) : null;
  const headingId = `studio-section-${section.key}`;
  return (
    <Stack spacing={1} component="section" aria-labelledby={heading ? headingId : undefined} data-testid={headingId}>
      {heading && (
        <Typography id={headingId} variant="overline" component="h2" sx={{ color: 'text.secondary', px: 0.5 }}>
          {heading}
        </Typography>
      )}
      <Card variant="outlined">
        <List disablePadding aria-label={heading ?? undefined}>
          {section.items.map((option, index) => {
            const Icon = STUDIO_OPTION_ICONS[option.icon];
            const label = t(option.labelKey);
            const badge = badges?.[option.key];
            return (
              <ListItem
                key={option.key}
                disablePadding
                divider={index < section.items.length - 1}
                secondaryAction={
                  <HelpTip title={t(option.infoKey)} label={t('studioMenu.infoButton', { vars: { label } })} placement="left" />
                }
              >
                <ListItemButton component={RouterLink} to={option.portal} sx={{ minHeight: 56, pr: 7 }} data-testid={`studio-option-item-${option.key}`}>
                  <ListItemIcon>
                    <Icon color="primary" aria-hidden />
                  </ListItemIcon>
                  <ListItemText primary={label} secondary={t(option.hintKey)} />
                  {badge && <NavCountBadge badge={badge.labelKey ? { ...badge, label: t(badge.labelKey, { vars: { count: badge.count } }) } : badge} />}
                  <ChevronRight aria-hidden sx={{ color: 'text.secondary' }} />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      </Card>
    </Stack>
  );
}
