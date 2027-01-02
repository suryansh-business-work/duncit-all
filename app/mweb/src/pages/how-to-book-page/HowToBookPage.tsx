import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import { radii } from '@duncit/auth-tokens';
import { howToBook, type BookingQuestion } from '@duncit/utils';
import heroPhoto from '../../assets/home/host.jpg';
import PageHeader from '../../components/PageHeader';
import PodAccordion from '../../components/pod-details/PodAccordion';
import SectionHeader from '../../components/SectionHeader';
import { useTranslation } from '../../i18n/useTranslation';
import BookingSteps from './BookingSteps';

/** How a pod is booked, in four steps, then the common questions. Public. RN twin: HowToBookScreen. */
export default function HowToBookPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [openKey, setOpenKey] = useState<BookingQuestion['key'] | null>(null);
  const guide = howToBook(t);

  return (
    <Stack data-testid="how-to-book-page" spacing={2.5} sx={{ maxWidth: 720, mx: 'auto', pb: 4 }}>
      <PageHeader testId="how-to-book-header" title={t('mweb.howToBook.title')} onBack={() => navigate(-1)} />
      {/* Decoration: the steps under it say everything. */}
      <Box
        component="img"
        src={heroPhoto}
        alt=""
        sx={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', objectPosition: 'center 55%', borderRadius: `${radii.xs}px`,
        }}
      />
      <BookingSteps steps={guide.steps} />
      <SectionHeader testId="how-to-book-questions" title={t('mweb.howToBook.questions')} />
      <Box>
        {guide.questions.map((item) => (
          <PodAccordion
            key={item.key}
            id={`how-to-book-${item.key}`}
            title={item.question}
            icon={<HelpOutlineRoundedIcon />}
            expanded={openKey === item.key}
            onChange={(open) => setOpenKey(open ? item.key : null)}
          >
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {item.answer}
            </Typography>
          </PodAccordion>
        ))}
      </Box>
    </Stack>
  );
}
