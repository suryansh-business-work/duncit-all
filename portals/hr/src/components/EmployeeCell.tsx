import { Stack, Typography } from '@mui/material';

/** A person in a grid cell: their name over their employee code. */
export default function EmployeeCell({ name, code }: Readonly<{ name: string; code: string }>) {
  return (
    <Stack component="span" sx={{ alignItems: 'flex-start', lineHeight: 1.2 }}>
      <Typography variant="body2" component="span" noWrap sx={{ fontWeight: 600 }}>
        {name}
      </Typography>
      <Typography variant="caption" component="span" noWrap sx={{ color: 'text.secondary' }}>
        {code}
      </Typography>
    </Stack>
  );
}
