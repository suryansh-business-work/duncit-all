/** What a notification has to say, whoever makes it: the console's own form, or a campaign. */
export function notificationTextProblem(input: {
  title?: string | null;
  body?: string | null;
}): { field: 'title' | 'body'; message: string } | null {
  if (!input.title?.trim()) return { field: 'title', message: 'Title required' };
  if (!input.body?.trim()) return { field: 'body', message: 'Body required' };
  return null;
}
