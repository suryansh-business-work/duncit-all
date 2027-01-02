import { ButtonBase, Stack, Typography } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import { useTranslation } from '@duncit/app-settings';

/** The invitation to a viewer who is not a freelancer yet. Native twin: GigFreelancerBanner. */
export default function GigFreelancerBanner({ onJoin }: Readonly<{ onJoin: () => void }>) {
  const { t } = useTranslation();
  return (
    <ButtonBase
      focusRipple
      data-testid="gig-freelancer-banner"
      onClick={onJoin}
      sx={{
        width: '100%',
        gap: 1.5,
        px: 2,
        py: 1.5,
        borderRadius: 3,
        bgcolor: 'action.selected',
        textAlign: 'left',
        justifyContent: 'flex-start',
        '&.Mui-focusVisible': { outline: 2, outlineStyle: 'solid', outlineColor: 'primary.main' },
      }}
    >
      <PersonOutlineRoundedIcon aria-hidden color="primary" />
      <Stack sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {t('gigJobs.board.joinTitle')}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {t('gigJobs.board.joinSub')}
        </Typography>
      </Stack>
      <ArrowForwardRoundedIcon aria-hidden color="primary" />
    </ButtonBase>
  );
}
