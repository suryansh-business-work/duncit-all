/** Who may send a post out without anyone else's yes. An editor writes posts too, and each of theirs waits for one of these. */
export const PUBLISH_ROLES: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];

/** An editor writes, schedules and retries posts too — each send goes through approval. */
export const EDITOR_ROLES: readonly string[] = [...PUBLISH_ROLES, 'MARKETING_EDITOR'];
