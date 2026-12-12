/** The limits the server enforces on a job post (server jobPost.validator.ts). */
export const JOB_POST_LIMITS = {
  title: 160,
  slug: 180,
  department: 80,
  summary: 500,
  description: 20_000,
  imageUrl: 1000,
  location: 120,
  education: 160,
  email: 254,
  seoTitle: 70,
  seoDescription: 170,
  experience: 60,
  openings: 10_000,
  salary: 1_000_000_000,
  sortOrder: 9999,
  lines: 30,
  lineLength: 300,
} as const;

export const linesOf = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export const isWebLinkOrEmpty = (value: string) => {
  if (!value) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** A whole number from 0 to `max`, or nothing. */
export const isWholeUpTo = (value: string, max: number) => {
  if (!value.trim()) return true;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= max;
};

export const bothInOrder = (low: string, high: string) => !low.trim() || !high.trim() || Number(low) <= Number(high);
