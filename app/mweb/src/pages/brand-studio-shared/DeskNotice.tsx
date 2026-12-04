import { Alert } from '@mui/material';

/** What the last action said: done (a status) or refused (an alert). */
export interface DeskNoticeValue {
  tone: 'success' | 'error';
  text: string;
}

/** The desk's one-line outcome. Native twin: brand-studio/DeskNotice. */
export default function DeskNotice({ notice, testId }: Readonly<{ notice: DeskNoticeValue | null; testId: string }>) {
  if (!notice) return null;
  const success = notice.tone === 'success';
  return (
    <Alert severity={success ? 'success' : 'error'} role={success ? 'status' : 'alert'} data-testid={testId}>
      {notice.text}
    </Alert>
  );
}
