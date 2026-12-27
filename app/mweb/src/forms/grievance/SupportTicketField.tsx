import type { Control } from 'react-hook-form';
import { MenuItem } from '@mui/material';
import { grievanceTicketFieldCopy } from '@duncit/i18n';
import type { GrievanceSupportTicketOption } from '@duncit/utils';
import RhfTextField from '../components/RhfTextField';
import { useTranslation } from '../../i18n/useTranslation';
import type { GrievanceValues } from './grievance.types';

interface Props {
  control: Control<GrievanceValues>;
  /** The user's own support history, newest first. */
  options: GrievanceSupportTicketOption[];
  loading?: boolean;
}

/**
 * Pick the support ticket this grievance follows, if there is one.
 *
 * A dropdown rather than a box to type in, because mWeb knows who is signed in
 * and can therefore offer the person's real tickets — a typed reference is a
 * reference that can be wrong, and the officer would be hunting for a ticket
 * number that never existed. The website, which has nobody signed in, is the
 * one surface that still asks for it as free text.
 *
 * Optional, so its first choice is "no ticket", and with no tickets at all there
 * is nothing to ask.
 */
export default function SupportTicketField({ control, options, loading }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = grievanceTicketFieldCopy(t);

  if (options.length === 0) return null;

  return (
    <RhfTextField
      control={control}
      name="support_ticket_ref"
      label={copy.label}
      hint={copy.selectHint}
      disabled={loading}
      select
      // MUI reads an empty value as "nothing chosen" and would otherwise leave
      // the label sitting on top of the placeholder.
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true, renderValue: renderValue(options, copy.placeholder) } }}
    >
      <MenuItem data-testid="support-ticket-option-none" value="">
        {copy.placeholder}
      </MenuItem>
      {options.map((option) => (
        <MenuItem key={option.value} data-testid={`support-ticket-option-${option.value}`} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </RhfTextField>
  );
}

/**
 * What the closed dropdown shows.
 *
 * Hoisted out of the JSX so the empty-value branch sits at nesting zero, and so
 * a chosen ticket reads back as the same `NO · title` line it was picked from
 * rather than as the bare reference.
 */
function renderValue(options: GrievanceSupportTicketOption[], placeholder: string) {
  return (value: unknown) => {
    const chosen = options.find((option) => option.value === value);
    return chosen?.label ?? placeholder;
  };
}
