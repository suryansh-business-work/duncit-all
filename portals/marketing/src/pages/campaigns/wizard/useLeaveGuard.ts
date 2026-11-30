import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';

/** A link that would replace this page: not one opened elsewhere, and not one within it. */
function leavingLink(event: MouseEvent): URL | null {
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  if (!link?.href || link.target === '_blank') return null;
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const { origin, pathname } = globalThis.location;
  const url = new URL(link.href);
  return url.origin === origin && url.pathname !== pathname ? url : null;
}

/**
 * Work that is nowhere but on this page is not thrown away unasked: closing the
 * tab gets the browser's own question, and the console's links and the page's
 * Back button get ours. Answers a way to leave.
 */
export function useLeaveGuard(dirty: boolean): (to: string) => Promise<void> {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const navigate = useNavigate();

  const leave = useCallback(
    async (to: string) => {
      const agreed =
        !dirty ||
        (await confirm({
          title: t('marketing.campaigns.leave.title'),
          message: t('marketing.campaigns.leave.text'),
          confirmLabel: t('marketing.campaigns.leave.discard'),
          cancelLabel: t('marketing.campaigns.leave.stay'),
          destructive: true,
        }));
      if (agreed) navigate(to);
    },
    [confirm, dirty, navigate, t],
  );

  useEffect(() => {
    if (!dirty) return undefined;
    const onClose = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const url = leavingLink(event);
      if (!url) return;
      // Before the router sees it: it would already have gone.
      event.preventDefault();
      event.stopPropagation();
      leave(`${url.pathname}${url.search}${url.hash}`);
    };
    globalThis.addEventListener('beforeunload', onClose);
    document.addEventListener('click', onClick, true);
    return () => {
      globalThis.removeEventListener('beforeunload', onClose);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, leave]);

  return leave;
}
