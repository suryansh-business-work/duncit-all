import { useState, type ReactNode } from 'react';
import { Typography } from '@mui/material';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import SettingsRow from './SettingsRow';

interface Props {
  testId: string;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  /** The current choice, shown before the chevron. */
  value?: string;
  children: ReactNode;
}

/** A row that opens its setting in a sheet. Native twin. */
export default function SettingsSheetRow({
  testId,
  icon,
  title,
  subtitle,
  value,
  children,
}: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsRow
        testId={testId}
        icon={icon}
        title={title}
        subtitle={subtitle}
        onClick={() => setOpen(true)}
        right={
          value ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {value}
            </Typography>
          ) : null
        }
      />
      <ResponsiveDialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        testId={`${testId}-sheet`}
        maxWidth="xs"
      >
        {children}
      </ResponsiveDialog>
    </>
  );
}
