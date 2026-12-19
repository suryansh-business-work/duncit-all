import { useRef, useState, type ChangeEvent } from 'react';
import { Alert, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Typography } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { useMutation } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { fileToBase64, NEARBY_TYPE_KEY, nearbyPdfPlaceText, nearbyPdfProblem, parseApiError } from '@duncit/utils';
import { answerOf } from '../attempt';
import { useTranslation } from '../i18n';
import type { NearbyPdf } from '../types';
import { READ_NEARBY_PDF } from './nearbyQueries';

function Found({ pdf, ticked, onToggle }: Readonly<{ pdf: NearbyPdf; ticked: readonly string[]; onToggle: (id: string) => void }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} data-testid="nearby-pdf-found">
      <Typography variant="subtitle2" component="h3">
        {pdf.rows.length > 0 ? t('strategic.nearby.pdf.foundTitle') : t('strategic.nearby.pdf.noneFound')}
      </Typography>
      <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {pdf.rows.map((row) => {
          const { id, name, entity_type } = row.record;
          return (
            <li key={id}>
              <FormControlLabel
                control={<Checkbox size="small" checked={ticked.includes(id)} onChange={() => onToggle(id)} slotProps={{ input: { 'aria-label': t('strategic.nearby.pdf.select', { vars: { name } }) } }} />}
                label={`${name} (${t(NEARBY_TYPE_KEY[entity_type])}): ${nearbyPdfPlaceText(t, row)}`}
              />
            </li>
          );
        })}
      </Stack>
      {pdf.unmatched_total > 0 ? (
        <>
          <Typography variant="subtitle2" component="h3">
            {t('strategic.nearby.pdf.unknownTitle', { vars: { count: pdf.unmatched_total } })}
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
            {pdf.unmatched.map((value) => (
              <Chip key={value} size="small" variant="outlined" label={value} />
            ))}
          </Stack>
        </>
      ) : null}
    </Stack>
  );
}

interface Props {
  anchorId: string;
  onClose: () => void;
  onShortlist: (ids: string[]) => void;
}

/** Reads a PDF for people Duncit already has. Nothing is saved from it unless they are put on a shortlist. */
export default function NearbyPdfDialog({ anchorId, onClose, onShortlist }: Readonly<Props>) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [pdf, setPdf] = useState<NearbyPdf | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [read] = useMutation<{ readStrategicNearbyPdf: NearbyPdf }>(READ_NEARBY_PDF);

  const open = async (file: File) => {
    const wrong = nearbyPdfProblem(t, file);
    setProblem(wrong);
    if (wrong) return;
    setBusy(true);
    try {
      const found = answerOf(await read({ variables: { anchor_id: anchorId, base64: await fileToBase64(file) } })).readStrategicNearbyPdf;
      setPdf(found);
      setTicked([]);
    } catch (error) {
      setProblem(parseApiError(error));
    } finally {
      setBusy(false);
    }
  };
  const chosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared, so the same file can be picked again after it was corrected.
    event.target.value = '';
    if (file) await open(file);
  };
  const toggle = (id: string) => setTicked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="nearby-pdf-title" data-testid="nearby-pdf">
      <DialogTitle id="nearby-pdf-title">{t('strategic.nearby.pdf.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('strategic.nearby.pdf.hint')}
          </Typography>
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={chosen} aria-label={t('strategic.nearby.pdf.choose')} data-testid="nearby-pdf-input" />
          <DuncitButton variant={pdf ? 'outlined' : 'contained'} startIcon={<UploadFileIcon />} loading={busy} onClick={() => input.current?.click()} data-testid="nearby-pdf-choose">
            {t(pdf ? 'strategic.nearby.pdf.another' : 'strategic.nearby.pdf.choose')}
          </DuncitButton>
          {problem ? <Alert severity="error">{problem}</Alert> : null}
          {pdf ? <Found pdf={pdf} ticked={ticked} onToggle={toggle} /> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('strategic.close')}</DuncitButton>
        {ticked.length > 0 ? (
          <DuncitButton variant="contained" onClick={() => onShortlist(ticked)} data-testid="nearby-pdf-shortlist">
            {t('strategic.shortlist.save', { count: ticked.length })}
          </DuncitButton>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
