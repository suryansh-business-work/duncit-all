import { useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Box, ButtonBase, Card, CardContent, Typography } from '@mui/material';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremiumOutlined';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import BadgeArt from '../../components/badges/BadgeArt';
import BadgeDetailsSheet from '../../components/badges/BadgeDetailsSheet';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import { useTranslation } from '../../i18n/useTranslation';

const USER_BADGES = gql`
  query UserBadgesPublic($user_id: ID!) {
    userBadges(user_id: $user_id) {
      id
      awarded_at
      awarded_reason
      badge {
        id
        title
        description
        image_url
        condition_type
        threshold
      }
    }
  }
`;

interface Props {
  userId: string;
}

/** Badges folded to one row ("6 unlocked"); tapping it shows them all. */
export default function PublicProfileBadges({ userId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading } = useQuery<any>(USER_BADGES, {
    variables: { user_id: userId },
    fetchPolicy: 'cache-and-network',
  });
  const badges = data?.userBadges ?? [];
  const [active, setActive] = useState<any>(null);
  const [open, setOpen] = useState(false);
  if (loading && !data) return null;
  if (badges.length === 0) return null;
  const Chevron = open ? ExpandMoreRoundedIcon : ChevronRightRoundedIcon;

  return (
    <Card data-testid="public-profile-badges">
      <ButtonBase
        data-testid="public-profile-badges-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        sx={{ width: '100%', minHeight: 56, gap: 1.5, p: 2, textAlign: 'left', justifyContent: 'flex-start' }}
      >
        <WorkspacePremiumIcon aria-hidden sx={{ color: 'accent.main' }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 600 }}>
            {t('mweb.profile.badges')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
            {t('mweb.badges.unlockedCount', { vars: { unlocked: badges.length } })}
          </Typography>
        </Box>
        <Chevron aria-hidden sx={{ color: 'text.secondary' }} />
      </ButtonBase>
      {open && (
        <CardContent sx={{ px: 2, pt: 0, '&:last-child': { pb: 2 } }}>
          <Box
            data-testid="public-profile-badges-grid"
            sx={{
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: { xs: 'repeat(4,1fr)', sm: 'repeat(6,1fr)' },
              ...RISE_CHILDREN_SX,
            }}
          >
            {badges.map((ub: any) => (
              <ButtonBase
                key={ub.id}
                data-testid={`public-profile-badges-badge-${ub.id}`}
                focusRipple
                onClick={() => setActive(ub)}
                aria-label={`View badge ${ub.badge?.title ?? ''}`}
                sx={{
                  borderRadius: '16px',
                  p: 0.5,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  minHeight: 44,
                  minWidth: 0,
                  '&:hover': { bgcolor: 'action.hover' },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'accent.main', outlineOffset: 2 },
                }}
              >
                <Box sx={{ mb: 1 }}>
                  <BadgeArt src={ub.badge?.image_url} width={56} />
                </Box>
                <Typography noWrap sx={{ fontSize: 13, fontWeight: 600, width: '100%', textAlign: 'center' }}>
                  {ub.badge?.title}
                </Typography>
              </ButtonBase>
            ))}
          </Box>
        </CardContent>
      )}
      <BadgeDetailsSheet
        open={!!active}
        onClose={() => setActive(null)}
        badge={active?.badge}
        awardedAt={active?.awarded_at}
        awardedReason={active?.awarded_reason}
      />
    </Card>
  );
}
