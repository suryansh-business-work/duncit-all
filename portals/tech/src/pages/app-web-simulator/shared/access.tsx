import type { ReactNode } from 'react';
import { gql, type TypedDocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { EmptyState, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import type { SimulatorMyAccess } from '@duncit/gql-types';

export type SimulatorAccess = Pick<SimulatorMyAccess, 'user_id' | 'actor_kind' | 'permissions' | 'is_admin'>;

export const MY_SIMULATOR_ACCESS: TypedDocumentNode<{ mySimulatorAccess: SimulatorAccess }> = gql`
  query TechMySimulatorAccess {
    mySimulatorAccess {
      user_id
      actor_kind
      permissions
      is_admin
    }
  }
`;

/**
 * What the signed-in person may do here. For showing and hiding only: the
 * server decides every operation again by itself.
 */
export function useSimulatorAccess() {
  const { data, loading, error } = useQuery(MY_SIMULATOR_ACCESS, { fetchPolicy: 'cache-first' });
  const access = data?.mySimulatorAccess;
  return {
    loading,
    error,
    access,
    isAdmin: access?.is_admin ?? false,
    can: (permission: string): boolean => access?.permissions.includes(permission) ?? false,
  };
}

interface Props {
  permission: string;
  children: ReactNode;
}

/** A page only for somebody who holds one permission; for anybody else, a sentence saying so. */
export function RequirePermission({ permission, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { loading, error, access, can } = useSimulatorAccess();
  return (
    <QueryGuard loading={loading && !access} error={error} errorText={error ? parseApiError(error) : undefined}>
      {can(permission) ? (
        children
      ) : (
        <EmptyState icon={<LockOutlinedIcon />} title={t('simulator.access.deniedTitle')} body={t('simulator.access.deniedBody')} />
      )}
    </QueryGuard>
  );
}
