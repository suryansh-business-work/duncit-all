import { Link as RouterLink } from 'react-router';
import { ButtonBase, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import { useTranslation } from '../../i18n/useTranslation';

/** The row that opens "How to book a pod", on the pages a person reads for help. RN twin: HowToBookLink. */
export default function HowToBookLink() {
  const { t } = useTranslation();
  return (
    <ButtonBase
      component={RouterLink}
      to="/how-to-book"
      data-testid="how-to-book-link"
      sx={(theme) => ({
        width: '100%',
        minHeight: 64,
        px: 2,
        gap: 1.5,
        borderRadius: '24px',
        bgcolor: 'background.paper',
        justifyContent: 'flex-start',
        '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      <ConfirmationNumberOutlinedIcon aria-hidden sx={{ color: 'accent.main' }} />
      <Typography variant="body1" sx={{ flex: 1, textAlign: 'left', fontWeight: 600 }}>
        {t('mweb.howToBook.title')}
      </Typography>
      <ChevronRightRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
