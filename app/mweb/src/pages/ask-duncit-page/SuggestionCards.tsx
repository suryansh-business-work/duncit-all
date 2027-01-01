import type { ComponentType } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardRounded';
import AssignmentIcon from '@mui/icons-material/AssignmentLateOutlined';
import ChatIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import ClubIcon from '@mui/icons-material/GroupsOutlined';
import HealthIcon from '@mui/icons-material/FavoriteBorderRounded';
import HelpIcon from '@mui/icons-material/AutoAwesomeOutlined';
import HostIcon from '@mui/icons-material/CampaignOutlined';
import JobsIcon from '@mui/icons-material/WorkOutlineRounded';
import MembersIcon from '@mui/icons-material/PeopleAltOutlined';
import NearIcon from '@mui/icons-material/NearMeOutlined';
import OrdersIcon from '@mui/icons-material/LocalShippingOutlined';
import PlatformIcon from '@mui/icons-material/InsightsOutlined';
import PodIcon from '@mui/icons-material/LocalActivityOutlined';
import ProductsIcon from '@mui/icons-material/Inventory2Outlined';
import ProfileIcon from '@mui/icons-material/PersonOutlineRounded';
import RegionIcon from '@mui/icons-material/PublicRounded';
import StatsIcon from '@mui/icons-material/BarChartRounded';
import UpcomingIcon from '@mui/icons-material/EventAvailableOutlined';
import VenueIcon from '@mui/icons-material/StorefrontOutlined';
import ApprovalsIcon from '@mui/icons-material/FactCheckOutlined';
import { askDuncitSuggestionCard, suggestionText, type AskDuncitCardIcon } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { Bootstrap } from './queries';

export const CARD_ICONS: Record<AskDuncitCardIcon, ComponentType<SvgIconProps>> = {
  approvals: ApprovalsIcon,
  attention: AssignmentIcon,
  chat: ChatIcon,
  club: ClubIcon,
  health: HealthIcon,
  help: HelpIcon,
  host: HostIcon,
  jobs: JobsIcon,
  members: MembersIcon,
  near: NearIcon,
  orders: OrdersIcon,
  platform: PlatformIcon,
  pod: PodIcon,
  products: ProductsIcon,
  profile: ProfileIcon,
  region: RegionIcon,
  stats: StatsIcon,
  upcoming: UpcomingIcon,
  venue: VenueIcon,
};

/** The round tinted picture at the head of a card or a history row. */
export const CARD_BADGE_SX = { width: 44, height: 44, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'action.selected', color: 'primary.main' } as const;

interface Props {
  suggestions: Bootstrap['suggestions'];
  disabled: boolean;
  onPick: (text: string) => void;
}

/** The questions to start from, one card each. Native twin: AskSuggestionCards. */
export default function SuggestionCards({ suggestions, disabled, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!suggestions.length) return null;
  return (
    <Stack component="ul" aria-label={t('askDuncit.suggestionsLabel')} sx={{ listStyle: 'none', m: 0, p: 0, gap: 1, width: '100%' }}>
      {suggestions.map((s) => {
        const text = suggestionText(s, t);
        const { icon, hintKey } = askDuncitSuggestionCard(s);
        const Icon = CARD_ICONS[icon];
        return (
          <li key={s.id}>
            <ButtonBase
              data-testid={`ask-duncit-suggestion-${s.id}`}
              disabled={disabled}
              onClick={() => onPick(text)}
              sx={{ width: '100%', minHeight: 68, p: 1.5, pr: 2, gap: 1.5, borderRadius: '20px', bgcolor: 'background.paper', textAlign: 'left', '&.Mui-disabled': { opacity: 0.5 } }}
            >
              <Box aria-hidden="true" sx={CARD_BADGE_SX}>
                <Icon />
              </Box>
              <Stack component="span" sx={{ flex: 1, minWidth: 0 }}>
                <Typography component="span" variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {text}
                </Typography>
                {hintKey && (
                  <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
                    {t(hintKey)}
                  </Typography>
                )}
              </Stack>
              <ArrowForwardIcon aria-hidden="true" fontSize="small" sx={{ color: 'text.secondary' }} />
            </ButtonBase>
          </li>
        );
      })}
    </Stack>
  );
}
