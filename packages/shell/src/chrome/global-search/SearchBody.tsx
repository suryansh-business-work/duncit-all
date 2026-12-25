import { useTranslation } from '../../i18n/useTranslation';
import { AiAnswer } from './AiAnswer';
import { ResultList } from './ResultList';
import { CoverageNote, ErrorLine, StatusLine } from './SearchStatus';
import type { ResultSection } from './sections';
import type { GlobalSearchAiData, GlobalSearchData, ResultOption, SearchMode } from './types';

interface Props {
  mode: SearchMode;
  text: string;
  sections: readonly ResultSection[];
  listId: string;
  activeIndex: number;
  onOpen: (option: ResultOption, newTab: boolean) => void;
  onHover: (index: number) => void;
  records: { result: GlobalSearchData | null; pending: boolean; error: Error | null; retry: () => void; tooShort: boolean };
  ai: { asked: string; result: GlobalSearchAiData | null; pending: boolean; error: Error | null; retry: () => void };
  /** The console's own section: still working, or failed. */
  extra: { pending: boolean; error: string | null; retry: () => void };
}

/** Everything under the box: the list, and whatever the list cannot say (working, nothing, failed, partial). */
export function SearchBody({ mode, text, sections, listId, activeIndex, onOpen, onHover, records, ai, extra }: Readonly<Props>) {
  const { t } = useTranslation();
  const list = <ResultList sections={sections} listId={listId} activeIndex={activeIndex} onOpen={onOpen} onHover={onHover} />;

  if (mode === 'ai') {
    if (ai.pending) return <StatusLine busy>{t('shell.globalSearch.aiThinking')}</StatusLine>;
    if (ai.error) return <ErrorLine message={t('shell.globalSearch.aiError')} onRetry={ai.retry} />;
    if (!ai.result) return <StatusLine>{t('shell.globalSearch.aiHint')}</StatusLine>;
    return (
      <>
        <AiAnswer result={ai.result} />
        {sections.length > 0 ? list : <StatusLine>{t('shell.globalSearch.aiNothing')}</StatusLine>}
        <CoverageNote coverage={ai.result} />
      </>
    );
  }

  const typed = text.trim().length > 0;
  let status = null;
  if (records.error) status = <ErrorLine message={t('shell.globalSearch.error')} onRetry={records.retry} />;
  else if (records.pending || (extra.pending && sections.length === 0)) status = <StatusLine busy>{t('shell.globalSearch.searching')}</StatusLine>;
  else if (records.tooShort) status = <StatusLine>{t('shell.globalSearch.tooShort')}</StatusLine>;
  else if (typed && sections.length === 0) status = <StatusLine>{t('shell.globalSearch.noResults', { vars: { text: text.trim() } })}</StatusLine>;
  return (
    <>
      {extra.error && <ErrorLine message={extra.error} onRetry={extra.retry} />}
      {list}
      {status}
      {records.result && <CoverageNote coverage={records.result} />}
    </>
  );
}
