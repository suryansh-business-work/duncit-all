import { ownerNamesOf } from '@modules/crm/marketing/userNames';
import type { AuthUser } from '@context';

/** The person behind a console action, by id and name — what a message's "initiated by" shows. */
export interface Actor {
  id: string;
  name: string;
}

export async function actorOf(user: Pick<AuthUser, 'id'>): Promise<Actor> {
  const names = await ownerNamesOf([{ owner_user_id: user.id }]);
  return { id: user.id, name: names.get(user.id) ?? '' };
}
