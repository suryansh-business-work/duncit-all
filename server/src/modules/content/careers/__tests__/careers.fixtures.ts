/** A complete, valid JobPostInput as the portal sends it. */
export const jobInput = (over: Record<string, unknown> = {}) => ({
  title: 'QA Tester',
  department: 'Quality',
  summary: 'Find bugs before members do.',
  description: 'Test every release.',
  employment_type: 'FULL_TIME',
  work_mode: 'HYBRID',
  location: 'Lucknow',
  ...over,
});

export const staffContext = (roles: string[] = ['WEBSITE_MANAGER']) =>
  ({ user: { id: 'staff-1', roles } }) as never;

export const anonymousContext = () => ({ user: null }) as never;
