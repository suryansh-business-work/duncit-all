import { useState, type ReactNode } from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { TextField, type TextFieldProps } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import JoinedRow from './JoinedRow';
import { useTranslation } from '../../i18n/useTranslation';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  icon: ReactNode;
  type?: 'text' | 'password';
  autoComplete?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  start?: ReactNode;
  end?: ReactNode;
  /** An error the form does not know about, such as "already registered". */
  errorText?: string | null;
  /** The message line under the card that describes this field. */
  describedBy?: string;
  inputRef?: TextFieldProps['inputRef'];
}

/**
 * A text or password box inside the joined card, bound to react-hook-form. The
 * message about it is drawn by the card, under all its rows; `describedBy`
 * ties the two together for a screen reader.
 */
export default function JoinedField<T extends FieldValues>({
  control,
  name,
  label,
  icon,
  type = 'text',
  autoComplete,
  autoFocus,
  disabled,
  start,
  end,
  errorText,
  describedBy,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const secret = type === 'password';

  const reveal = secret ? (
    <DuncitIconButton
      onClick={() => setShown((value) => !value)}
      aria-label={t(shown ? 'mweb.auth.hidePassword' : 'mweb.auth.showPassword')}
      aria-pressed={shown}
      data-testid={`${name}-reveal`}
    >
      {shown ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
    </DuncitIconButton>
  ) : null;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, ...field }, fieldState }) => {
        const invalid = Boolean(fieldState.error) || Boolean(errorText);
        return (
          <JoinedRow icon={icon} invalid={invalid} start={start} end={secret ? reveal : end}>
            <TextField
              {...field}
              inputRef={ref}
              data-testid={name}
              variant="standard"
              placeholder={label}
              type={secret && !shown ? 'password' : 'text'}
              autoComplete={autoComplete}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the step the person just asked for (WCAG 2.4.3)
              autoFocus={autoFocus}
              disabled={disabled}
              error={invalid}
              fullWidth
              slotProps={{
                input: { disableUnderline: true },
                htmlInput: {
                  'data-testid': `field-${name}`,
                  'aria-describedby': describedBy,
                  // The placeholder goes once something is typed; the name stays.
                  'aria-label': label,
                },
              }}
            />
          </JoinedRow>
        );
      }}
    />
  );
}
