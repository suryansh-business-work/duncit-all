import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { StageProblem } from '@/features/lead-stages/stageErrors';
import { useTranslation } from '@/hooks/useTranslation';

/** Why a save was refused, one line per broken rule — "Stage 3: …" when it is about one stage. */
export function StageProblems({ problems }: Readonly<{ problems: readonly StageProblem[] }>) {
  const { t } = useTranslation();
  return (
    <>
      {problems.map((problem, i) => (
        <StatusBox
          key={`${problem.stage ?? 'list'}-${i}`}
          tone="danger"
          message={
            problem.stage === null
              ? problem.message
              : `${t('crmFunnel.stages.stageNumber', { vars: { number: problem.stage } })}: ${problem.message}`
          }
          testID={`stages-problem-${i}`}
        />
      ))}
    </>
  );
}

interface Props {
  /** A read again that failed while the list is already on screen. */
  loadError: string | null;
  /** A rule the whole list breaks (too few stages, no Won stage, …). */
  listError: string | undefined;
  problems: readonly StageProblem[];
  notice: string | null;
}

/** What the editor has to say above the list: a failed read, a broken rule, a refused or finished save. */
export function StagesNotices({ loadError, listError, problems, notice }: Readonly<Props>) {
  return (
    <>
      {loadError ? (
        <StatusBox tone="danger" message={loadError} testID="stages-load-error" />
      ) : null}
      {listError ? (
        <StatusBox tone="danger" message={listError} testID="stages-list-error" />
      ) : null}
      <StageProblems problems={problems} />
      {notice ? <StatusBox tone="success" message={notice} testID="stages-notice" /> : null}
    </>
  );
}
