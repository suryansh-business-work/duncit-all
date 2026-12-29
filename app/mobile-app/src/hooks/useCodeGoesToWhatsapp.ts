import { useMeStore } from '@/stores/me.store';

/**
 * An account that joined with a number holds no address, so the codes it asks
 * for arrive on WhatsApp and the copy has to say so. False while the account is
 * still loading.
 */
export function useCodeGoesToWhatsapp(): boolean {
  const me = useMeStore((s) => s.data?.me);
  return Boolean(me) && !me?.email;
}
