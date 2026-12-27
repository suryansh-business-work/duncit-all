/** Answers each operation by its name and records what was sent — for cards that save through a mutation. */
import type { ReactElement } from 'react';
import { ApolloLink } from '@apollo/client';
import { Observable } from '@apollo/client/utilities';
import { MockedProvider } from '@apollo/client/testing/react';
import { render } from '@testing-library/react';

export type ScriptedAnswer = Record<string, unknown> | Error;

export interface SentOperation {
  name: string;
  variables: Record<string, unknown>;
}

const scriptedLink = (answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[]) =>
  new ApolloLink((operation) => {
    const name = operation.operationName ?? '';
    sent.push({ name, variables: operation.variables });
    return new Observable((observer) => {
      const answer = answers[name] ?? new Error(`No scripted answer for ${name}`);
      observer.next(answer instanceof Error ? { errors: [{ message: answer.message }] } : { data: answer });
      observer.complete();
    });
  });

export function renderScripted(ui: ReactElement, answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = []) {
  const link = scriptedLink(answers, sent);
  const tree = (child: ReactElement) => <MockedProvider link={link}>{child}</MockedProvider>;
  const view = render(tree(ui));
  return { ...view, rerenderWith: (next: ReactElement) => view.rerender(tree(next)) };
}
