import { Box } from '@mui/material';

interface Props {
  html: string;
  title: string;
  /** What the frame says while there is no email. */
  placeholder: string;
  width?: number | string;
  minHeight?: number;
}

const placeholderDoc = (text: string) => `<div style="font-family:sans-serif;padding:24px">${text}</div>`;

/** A rendered email in a frame of its own: its styles cannot reach the console, and nothing in it runs. */
export default function CampaignHtmlFrame({ html, title, placeholder, width = '100%', minHeight = 520 }: Readonly<Props>) {
  return (
    <Box
      component="iframe"
      sandbox=""
      title={title}
      srcDoc={html || placeholderDoc(placeholder)}
      sx={{
        display: 'block',
        width,
        maxWidth: '100%',
        mx: 'auto',
        minHeight,
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        bgcolor: 'common.white',
      }}
    />
  );
}
