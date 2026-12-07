import { Box, CircularProgress, Stack, Tooltip, Typography } from '@mui/material';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { DICTATION_BARS, type DictationEnd } from '@duncit/utils';

export interface DictationBarLabels {
  cancel: string;
  /** Stop, and put what was said in the box. */
  done: string;
  /** Stop, and send what was said at once. */
  send: string;
  /** Told to a screen reader while it listens. */
  listening: string;
  /** Told to a screen reader while the words are read. */
  reading: string;
}

export interface DictationBarProps {
  /** Loudness from 0 to 1, oldest first: one bar each. */
  levels: readonly number[];
  /** The words are being read: the buttons wait. Chat boxes leave it out: they close the bar and read behind the box. */
  reading?: boolean;
  /** The words heard so far, written live above the wave. */
  heard?: string;
  labels: DictationBarLabels;
  onEnd: (end: DictationEnd) => void;
}

/** Read by a screen reader, not drawn. */
const SCREEN_READER_ONLY = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

/** One name per place in the wave: a bar keeps its place while the sound moves through it. */
const BAR_IDS = Array.from({ length: DICTATION_BARS }, (_unused, place) => `bar-${place}`);

/**
 * The live words: at most three lines, and the newest stay in sight (the
 * column runs bottom up, so older lines leave at the top).
 */
function Heard({ words }: Readonly<{ words: string }>) {
  return (
    <Box data-testid="dictation-heard" sx={{ display: 'flex', flexDirection: 'column-reverse', maxHeight: (theme) => `calc(3 * ${theme.typography.body2.lineHeight} * ${theme.typography.body2.fontSize})`, overflow: 'hidden', px: 1, pt: 0.5 }}>
      <Typography variant="body2" sx={{ color: 'text.primary', overflowWrap: 'anywhere' }}>
        {words}
      </Typography>
    </Box>
  );
}

/** The quietest bar is a dot; the loudest fills the bar's height. */
const barHeight = (level: number) => `calc(var(--dot) + ${level} * (100% - var(--dot)))`;

function Wave({ levels }: Readonly<{ levels: readonly number[] }>) {
  return (
    <Stack
      direction="row"
      aria-hidden
      data-testid="dictation-wave"
      sx={{ flex: 1, minWidth: 0, height: (theme) => theme.spacing(4), alignItems: 'center', justifyContent: 'flex-end', gap: 0.375, overflow: 'hidden', '--dot': (theme) => theme.spacing(0.25) }}
    >
      {BAR_IDS.map((id, place) => {
        const level = levels[place] ?? 0;
        return <Box key={id} sx={{ flex: '0 0 auto', width: (theme) => theme.spacing(0.25), height: barHeight(level), borderRadius: 1, bgcolor: level > 0 ? 'text.secondary' : 'text.disabled' }} />;
      })}
    </Stack>
  );
}

/**
 * The chat box while somebody speaks, as in every chat app: throw it away, a
 * live wave, put the words in the box, or send them at once. Native twin:
 * AskDictationBar.
 */
export function DictationBar({ levels, reading = false, heard = '', labels, onEnd }: Readonly<DictationBarProps>) {
  return (
    <Stack sx={{ width: '100%', minWidth: 0 }}>
      {heard ? <Heard words={heard} /> : null}
      <Stack direction="row" spacing={1} data-testid="dictation-bar" sx={{ alignItems: 'center', width: '100%', minWidth: 0 }}>
        <Tooltip title={labels.cancel}>
          <span>
            <DuncitIconButton aria-label={labels.cancel} onClick={() => onEnd('CANCEL')} disabled={reading} sx={{ border: 1, borderColor: 'divider' }}>
              <CloseRoundedIcon fontSize="small" />
            </DuncitIconButton>
          </span>
        </Tooltip>
        <Box role="status" sx={SCREEN_READER_ONLY}>
          {reading ? labels.reading : labels.listening}
        </Box>
        {reading ? (
          <Stack sx={{ flex: 1, alignItems: 'center' }}>
            <CircularProgress size={20} aria-hidden />
          </Stack>
        ) : (
          <Wave levels={levels} />
        )}
        <Tooltip title={labels.done}>
          <span>
            <DuncitIconButton aria-label={labels.done} onClick={() => onEnd('KEEP')} disabled={reading} sx={{ border: 1, borderColor: 'divider' }}>
              <StopRoundedIcon fontSize="small" />
            </DuncitIconButton>
          </span>
        </Tooltip>
        <Tooltip title={labels.send}>
          <span>
            <DuncitIconButton
              aria-label={labels.send}
              onClick={() => onEnd('SEND')}
              disabled={reading}
              sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.dark' } }}
            >
              <ArrowUpwardRoundedIcon fontSize="small" />
            </DuncitIconButton>
          </span>
        </Tooltip>
      </Stack>
    </Stack>
  );
}
