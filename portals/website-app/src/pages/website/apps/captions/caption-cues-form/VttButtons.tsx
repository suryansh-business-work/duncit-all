import { useRef, type ChangeEvent } from 'react';
import FileDownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import FileUploadIcon from '@mui/icons-material/FileUploadOutlined';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { CAPTION_MAX_CUES, cuesToVtt, parseVtt, type CaptionCue } from '@duncit/utils';

interface Props {
  /** The file name the download is saved under, without `.vtt`. */
  fileName: string;
  /** The lines as they are in the editor now. */
  current: () => CaptionCue[];
  onImport: (cues: CaptionCue[]) => void;
}

/** Bring lines in from a .vtt (or .srt) file, or take the editor's lines out as one. */
export default function VttButtons({ fileName, current, onImport }: Readonly<Props>) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  const read = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const cues = parseVtt(await file.text());
    if (cues.length === 0) notifyError(t('websiteApp.apps.captions.importEmpty'));
    else if (cues.length > CAPTION_MAX_CUES) notifyError(t('websiteApp.apps.captions.tooMany', { vars: { max: CAPTION_MAX_CUES } }));
    else {
      onImport(cues);
      notifySuccess(t('websiteApp.apps.captions.imported', { vars: { count: cues.length } }));
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([cuesToVtt(current())], { type: 'text/vtt' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}.vtt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <input ref={inputRef} type="file" accept=".vtt,.srt,text/vtt" hidden data-testid="vtt-file" onChange={read} />
      <DuncitButton variant="outlined" size="small" startIcon={<FileUploadIcon />} onClick={() => inputRef.current?.click()}>
        {t('websiteApp.apps.captions.importVtt')}
      </DuncitButton>
      <DuncitButton variant="outlined" size="small" startIcon={<FileDownloadIcon />} onClick={download}>
        {t('websiteApp.apps.captions.exportVtt')}
      </DuncitButton>
    </>
  );
}
