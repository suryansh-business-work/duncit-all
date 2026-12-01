import { ApolloLink, Observable } from '@apollo/client';
import { aiLimitObserver } from '@duncit/utils';

/** Notices a response an AI usage limit stopped, so AiLimitHost can say why. Twin of the portal shell's. */
export const aiLimitLink = new ApolloLink((operation, forward) => new Observable((observer) => forward(operation).subscribe(aiLimitObserver(observer))));
