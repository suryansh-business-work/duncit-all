import { Box, Chip, Typography } from '@mui/material';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PersonSearchOutlinedIcon from '@mui/icons-material/PersonSearchOutlined';
import { ResultRowLead } from './ResultRowLead';
import type { ResultOption } from './types';

interface Props {
  option: ResultOption;
  /** `gs-option-<n>`: what the input's aria-activedescendant points at. */
  domId: string;
  active: boolean;
  onOpen: (option: ResultOption, newTab: boolean) => void;
  onHover: () => void;
}

/** One row: a page of a console or a record found in one. */
export function ResultRow({ option, domId, active, onOpen, onHover }: Readonly<Props>) {
  const isPage = option.kind === 'page';
  const title = isPage ? option.label : option.title;
  const detail = isPage ? option.section : option.subtitle;
  const elsewhere = isPage && option.portal !== null;
  const thumbnailUrl = isPage ? undefined : option.thumbnailUrl;
  const meta = isPage ? undefined : option.meta;
  return (
    <Box
      role="option"
      tabIndex={-1}
      id={domId}
      aria-selected={active}
      onMouseMove={onHover}
      onClick={(event) => onOpen(option, event.ctrlKey || event.metaKey)}
      // The box keeps focus and drives the list; this is for a row focused by other means.
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(option, event.ctrlKey || event.metaKey);
        }
      }}
      data-testid={`global-search-option-${option.id}`}
      sx={{
        display: 'flex',
        gap: 1.5,
        alignItems: 'flex-start',
        borderRadius: 1,
        px: 1.5,
        py: 1,
        cursor: 'pointer',
        bgcolor: active ? 'action.selected' : 'transparent',
        '&:hover': { bgcolor: 'action.hover' },
        '&:focus-visible': { outline: 2, outlineColor: 'primary.main' },
      }}
    >
      {thumbnailUrl === undefined ? (
        <Box sx={{ color: 'text.secondary', pt: 0.25, display: 'flex' }} aria-hidden>
          {isPage ? <DescriptionOutlinedIcon fontSize="small" /> : <PersonSearchOutlinedIcon fontSize="small" />}
        </Box>
      ) : (
        <ResultRowLead thumbnailUrl={thumbnailUrl} />
      )}
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {detail && (
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block' }}>
            {detail}
          </Typography>
        )}
      </Box>
      {meta && (
        <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
          {meta}
        </Typography>
      )}
      {elsewhere && <Chip size="small" variant="outlined" label={option.portalName} icon={<OpenInNewIcon />} />}
    </Box>
  );
}
