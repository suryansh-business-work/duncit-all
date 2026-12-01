import { GraphQLError } from 'graphql';

/** One thing to fix, and where: `components[0].values.heading`. */
export interface WxIssue {
  path: string;
  message: string;
}

/**
 * Collects every mistake, so a person or an agent fixes them all at once. What
 * is wrong can never be saved; what is only needed before visitors see it
 * (a heading still empty, words that cannot be read) holds back the publish,
 * so a draft can be saved half done.
 */
export class WxIssues {
  readonly wrong: WxIssue[] = [];
  readonly needed: WxIssue[] = [];

  add(path: string, message: string): void {
    this.wrong.push({ path, message });
  }

  need(path: string, message: string): void {
    this.needed.push({ path, message });
  }

  get all(): WxIssue[] {
    return [...this.wrong, ...this.needed];
  }

  /** Refuses what cannot even be a draft. */
  refuseWrong(): void {
    if (this.wrong.length > 0) throw invalid(this.wrong);
  }

  /** Refuses anything visitors must not see. */
  refuseAny(): void {
    if (this.all.length > 0) throw invalid(this.all);
  }
}

export function invalid(issues: readonly WxIssue[]): GraphQLError {
  const message = issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
  return new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', issues } });
}

export const badInput = (path: string, message: string): GraphQLError => invalid([{ path, message }]);

export const notFound = (what: string): GraphQLError => new GraphQLError(`There is no ${what} with this id.`, { extensions: { code: 'NOT_FOUND' } });

/** Somebody saved in between: the newer version is named so the caller can read it and try again. */
export const versionConflict = (what: string, expected: number, current: number): GraphQLError =>
  new GraphQLError(`This ${what} was changed by somebody else (version ${current}, you have ${expected}). Read it again and repeat your change.`, {
    extensions: { code: 'VERSION_CONFLICT', current_version: current },
  });

export const refused = (message: string): GraphQLError => new GraphQLError(message, { extensions: { code: 'CONFLICT' } });
