import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { ROLES } from './queries';

/** Every Duncit role by its name, as the options of a select and as a label for a key. */
export function useRoles() {
  const { data } = useQuery(ROLES, { fetchPolicy: 'cache-first' });
  const options = useMemo(() => (data?.publicRoles ?? []).map(({ key, name }) => ({ value: key, label: name })), [data]);
  const nameOf = useCallback((key: string): string => options.find((option) => option.value === key)?.label ?? key, [options]);
  return { options, nameOf };
}
