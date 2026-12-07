import { useId } from 'react';
import { Alert, Box, Stack, TextField } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import type { CategoryOption, CategoryScope } from '@duncit/earn-meeting';
import { useCategoryPicker, type CategoryStepProps } from '@duncit/earn-meeting/react';
import { LoadState } from './LoadState';

/**
 * Super → Category → Sub, the picker the apps' Earn gate opens with. A level is
 * required only when it has options, so a leaf category never dead-ends.
 * Native selects: the phone's own picker on mobile, a plain list on desktop.
 */
export function CategoryStep({ graphqlUrl, copy, initial, submitting, onContinue }: Readonly<CategoryStepProps>) {
  const { scope, error, supers, cats, subs, pick, submit, failed, loading, reload } = useCategoryPicker(graphqlUrl, copy, initial, onContinue);
  const errorId = useId();

  const field = (label: string, level: keyof CategoryScope, options: CategoryOption[]) => (
    <TextField
      select
      fullWidth
      label={label}
      value={scope[level]}
      onChange={(event) => pick(level, event.target.value)}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true }, htmlInput: { 'aria-describedby': error ? errorId : undefined } }}
    >
      <option value="">{copy.choose}</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </TextField>
  );

  return (
    <Stack spacing={2.5}>
      {field(copy.superLabel, 'super_category_id', supers)}
      {cats.length > 0 ? field(copy.categoryLabel, 'category_id', cats) : null}
      {subs.length > 0 ? field(copy.subLabel, 'sub_category_id', subs) : null}
      <LoadState loading={loading} error={failed} onRetry={reload} loadingLabel={copy.loading} retryLabel={copy.retry} />
      {error ? (
        <Alert id={errorId} severity="error">
          {error}
        </Alert>
      ) : null}
      <Box>
        <DuncitButton variant="contained" endIcon={<ArrowForwardIcon />} onClick={submit} disabled={submitting || loading}>
          {submitting ? copy.loading : copy.continue}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
