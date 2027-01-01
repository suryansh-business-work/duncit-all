import type { ReactNode } from 'react';
import { Stack } from '@mui/material';
import SectionHeader from '../../components/SectionHeader';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  title: string;
  /** The section's own id; its link is `${testId}-see-all`. */
  testId: string;
  /** Sits right after the title's words (an ⓘ about the section). */
  titleAfter?: ReactNode;
  /** Shows "See all" and opens the full list. */
  onSeeAll?: () => void;
  children: ReactNode;
}

/** One section of Home: its title, then the content 16px under it. Native
 * twin: HomeSection. */
export default function HomeSection({ title, titleAfter, testId, onSeeAll, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid={testId} component="section" spacing={AIRY.title} sx={{ minWidth: 0 }}>
      {/* The link's 44px tap area does not push the content away from the title. */}
      <Stack sx={{ height: 24, justifyContent: 'center' }}>
        <SectionHeader
          testId={`${testId}-header`}
          actionTestId={`${testId}-see-all`}
          title={title}
          titleAfter={titleAfter}
          actionLabel={t('mweb.home.seeAll')}
          onAction={onSeeAll}
        />
      </Stack>
      {children}
    </Stack>
  );
}
