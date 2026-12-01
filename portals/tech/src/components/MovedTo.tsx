import { Navigate, useLocation } from 'react-router';

/** A page that moved: opens its new address, keeping whatever the old link filtered by. */
export default function MovedTo({ to }: Readonly<{ to: string }>) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}
