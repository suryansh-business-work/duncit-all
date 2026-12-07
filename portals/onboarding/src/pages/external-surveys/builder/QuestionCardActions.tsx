import { Stack } from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  index: number;
  total: number;
  onMove: (from: number, to: number) => void;
  onDuplicate: (index: number) => void;
  onRemove: (index: number) => void;
}

const K = 'externalSurveys.builder';

/** Move up, move down, duplicate and remove: the keyboard's way to do what dragging the handle does. */
export default function QuestionCardActions({ index, total, onMove, onDuplicate, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const vars = { vars: { n: index + 1 } };
  return (
    <Stack direction="row" spacing={0.25}>
      <DuncitIconButton size="small" aria-label={t(`${K}.moveUp`, vars)} disabled={index === 0} onClick={() => onMove(index, index - 1)} data-testid={`question-up-${index}`}>
        <ArrowUpwardIcon fontSize="small" />
      </DuncitIconButton>
      <DuncitIconButton
        size="small"
        aria-label={t(`${K}.moveDown`, vars)}
        disabled={index === total - 1}
        onClick={() => onMove(index, index + 1)}
        data-testid={`question-down-${index}`}
      >
        <ArrowDownwardIcon fontSize="small" />
      </DuncitIconButton>
      <DuncitIconButton size="small" aria-label={t(`${K}.duplicateQuestion`, vars)} onClick={() => onDuplicate(index)} data-testid={`question-duplicate-${index}`}>
        <ContentCopyIcon fontSize="small" />
      </DuncitIconButton>
      <DuncitIconButton size="small" color="error" aria-label={t(`${K}.removeQuestion`, vars)} onClick={() => onRemove(index)} data-testid={`question-remove-${index}`}>
        <DeleteIcon fontSize="small" />
      </DuncitIconButton>
    </Stack>
  );
}
