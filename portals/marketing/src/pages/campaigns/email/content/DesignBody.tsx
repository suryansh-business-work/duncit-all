import { Suspense, lazy } from 'react';
import { Box } from '@mui/material';
import { Loader } from '@duncit/ui';

// The Communications console's own designer, mounted from its source: one
// canvas, two consoles. The Dockerfile copies that source for the build and the
// deploy filter rebuilds this console when it changes. Fetched when it is
// opened: grapesjs and its MJML plugin are larger than the rest of this area.
const MjmlDesignPane = lazy(() => import('../../../../../../communications/src/pages/email-templates-page/MjmlDesignPane'));

interface Props {
  value: string;
  onChange: (value: string) => void;
}

/** The same MJML, built by dragging blocks. */
export default function DesignBody({ value, onChange }: Readonly<Props>) {
  return (
    <Box sx={{ display: 'flex', height: 620, border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
      <Suspense fallback={<Loader />}>
        <MjmlDesignPane value={value} onChange={onChange} />
      </Suspense>
    </Box>
  );
}
