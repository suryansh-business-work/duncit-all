import type { HTMLAttributes, Key } from 'react';
import { Box } from '@mui/material';
import type { CategoryOption } from './queries';

/** The display name of the option with `id`, or '' while the list loads. */
export const categoryName = (list: CategoryOption[], id: string) => list.find((c) => c.id === id)?.name ?? '';

/**
 * An Autocomplete `renderOption` whose `<li>` carries its level's test id and
 * the category id: `<testId>-option-<id>` (e.g. `category-step-super-option-s1`).
 * Shared by the host-apply CategoryStep and mWeb's pod-idea CategoryCascade.
 */
export const optionWithTestId =
  (testId: string, list: CategoryOption[]) =>
  ({ key, ...props }: HTMLAttributes<HTMLLIElement> & { key?: Key }, id: string) => (
    <Box component="li" key={key} {...props} data-testid={`${testId}-option-${id}`}>
      {categoryName(list, id)}
    </Box>
  );
