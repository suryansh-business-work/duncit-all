import { useId } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { ResultRow } from './ResultRow';
import type { ResultSection } from './sections';
import type { ResultOption } from './types';

interface Props {
  sections: readonly ResultSection[];
  /** The id of the listbox, so the input can name it in aria-controls. */
  listId: string;
  activeIndex: number;
  onOpen: (option: ResultOption, newTab: boolean) => void;
  onHover: (index: number) => void;
}

/** The results, grouped under headings; the whole thing is one listbox the input controls. */
export function ResultList({ sections, listId, activeIndex, onOpen, onHover }: Readonly<Props>) {
  const { t } = useTranslation();
  const prefix = useId();
  let index = -1;
  return (
    <Box id={listId} role="listbox" aria-label={t('shell.globalSearch.results')}>
      {sections.map((section) => (
        <Box key={section.id} role="group" aria-labelledby={`${prefix}-${section.id}`} sx={{ mb: 1 }}>
          <Typography id={`${prefix}-${section.id}`} variant="overline" sx={{ color: 'text.secondary', px: 1.5, display: 'block' }}>
            {section.heading}
            {section.portalName ? ` · ${section.portalName}` : ''}
            {section.total !== undefined && section.total > section.options.length
              ? ` · ${t('shell.globalSearch.moreFound', { vars: { shown: section.options.length, total: section.total } })}`
              : ''}
          </Typography>
          <Box role="presentation">
            {section.options.map((option) => {
              index += 1;
              const position = index;
              return (
                <ResultRow
                  key={option.id}
                  option={option}
                  domId={`${listId}-${position}`}
                  active={position === activeIndex}
                  onOpen={onOpen}
                  onHover={() => onHover(position)}
                />
              );
            })}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
