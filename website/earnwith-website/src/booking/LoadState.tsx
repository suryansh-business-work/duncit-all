import { GHOST_BUTTON } from './ui';

interface Props {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  loadingLabel: string;
  retryLabel: string;
}

/** The loading line or the failure with a retry, for any step that reads from the server first. Renders nothing once loaded. */
export function LoadState({ loading, error, onRetry, loadingLabel, retryLabel }: Readonly<Props>) {
  if (error) {
    return (
      <div role="alert" className="rounded-2xl border border-line bg-primary-light p-4 text-sm text-ink">
        <p>{error}</p>
        <button type="button" className={`${GHOST_BUTTON} mt-3`} onClick={onRetry}>
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
          {retryLabel}
        </button>
      </div>
    );
  }
  if (!loading) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-ink-soft" role="status">
      <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
      {loadingLabel}
    </p>
  );
}
