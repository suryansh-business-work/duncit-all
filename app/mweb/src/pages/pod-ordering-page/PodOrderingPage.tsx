import { useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import SmartDisplayOutlinedIcon from '@mui/icons-material/SmartDisplayOutlined';
import { podOrderingSections, type OrderingSection } from '@duncit/utils';
import PageHeader from '../../components/PageHeader';
import PodAccordion from '../../components/pod-details/PodAccordion';
import { useTranslation } from '../../i18n/useTranslation';
import OrderingReasons from './OrderingReasons';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

const ICONS: Record<OrderingSection['key'], ReactElement> = {
  pods: <HomeOutlinedIcon />,
  clubs: <GroupsOutlinedIcon />,
  map: <MapOutlinedIcon />,
  search: <SearchRoundedIcon />,
  explore: <SmartDisplayOutlinedIcon />,
  shop: <ShoppingBagOutlinedIcon />,
  ads: <CampaignOutlinedIcon />,
};

/** What decides the order of each list, one open answer at a time. Public. RN twin: PodOrderingScreen. */
export default function PodOrderingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [openKey, setOpenKey] = useState<OrderingSection['key'] | null>('pods');
  const sections = podOrderingSections(t);

  return (
    <Stack data-testid="pod-ordering-page" spacing={2} sx={{ maxWidth: 720, mx: 'auto', pb: 4, ...RISE_CHILDREN_SX }}>
      <PageHeader testId="pod-ordering-header" title={t('mweb.podOrdering.title')} onBack={() => navigate(-1)} />
      <Typography variant="body1" sx={{ color: 'text.secondary' }}>
        {t('mweb.podOrdering.intro')}
      </Typography>
      <Box>
        {sections
          .filter((section) => section.key !== 'ads')
          .map((section) => (
            <PodAccordion
              key={section.key}
              id={`pod-ordering-${section.key}`}
              title={section.title}
              icon={ICONS[section.key]}
              expanded={openKey === section.key}
              onChange={(open) => setOpenKey(open ? section.key : null)}
            >
              <OrderingReasons points={section.points} />
            </PodAccordion>
          ))}
        {/* Ads are not a list a person opens: the promise stays on screen. */}
        {sections
          .filter((section) => section.key === 'ads')
          .map((section) => (
            <Stack
              key={section.key}
              data-testid="pod-ordering-ads"
              direction="row"
              spacing={1.5}
              sx={{ bgcolor: 'action.hover', borderRadius: '24px', p: 2 }}
            >
              <Box aria-hidden sx={{ color: 'accent.main', display: 'flex' }}>
                {ICONS.ads}
              </Box>
              <Box>
                <Typography component="h2" variant="body1" sx={{ fontWeight: 600 }}>
                  {section.title}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {section.points.join(' ')}
                </Typography>
              </Box>
            </Stack>
          ))}
      </Box>
    </Stack>
  );
}
