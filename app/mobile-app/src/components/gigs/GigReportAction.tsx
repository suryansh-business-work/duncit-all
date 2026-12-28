import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { GIG_REPORTS_FLAG, canReportGig, type GigJob } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ReportContentSheet } from '@/components/content-report/ReportContentSheet';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { isStudioAppBuild } from '@/hooks/useStudioAppPromo';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Report a gig to the Legal team — offered to everyone but its poster. Always
 * there in a studio app (Gig Jobs is an app of member-posted gigs, so the App
 * Store asks for it); in the member app only while its switch is on. mWeb twin:
 * GigJobDetail's Report, opened by GigsShell.
 */
export function GigReportAction({ job }: Readonly<{ job: Pick<GigJob, 'id' | 'is_mine'> }>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const flagOn = useFeatureFlag(GIG_REPORTS_FLAG);
  const [targetId, setTargetId] = useState<string | null>(null);
  if (!canReportGig(job) || !(flagOn || isStudioAppBuild())) return null;
  return (
    <>
      <DuncitButton
        testID="gig-report"
        label={t('contentReport.reportGig')}
        variant="ghost"
        icon={<MaterialIcons name="outlined-flag" size={18} color={accent} />}
        onPress={() => setTargetId(job.id)}
      />
      <ReportContentSheet targetId={targetId} kind="GIG" onClose={() => setTargetId(null)} />
    </>
  );
}
