import { Alert, Box } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';

interface Props {
  title: string;
  body: string;
  /** The button's words. */
  open: string;
  /** The page's new address, in the console it moved to. */
  href: string;
  testId: string;
}

/**
 * The old address of a page that moved to another console, kept so a bookmark
 * or a shared link still leads somewhere. (A page that moved within this
 * console redirects: MovedTo.)
 */
export default function ConsoleMoved({ title, body, open, href, testId }: Readonly<Props>) {
  return (
    <Box data-testid={testId}>
      <PageHeader title={title} sx={{ mb: 2 }} />
      <Alert
        severity="info"
        action={
          <DuncitButton
            variant="contained"
            size="small"
            startIcon={<OpenInNewIcon />}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`${testId}-open`}
          >
            {open}
          </DuncitButton>
        }
      >
        {body}
      </Alert>
    </Box>
  );
}
