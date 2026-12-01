import { ApolloLink, Observable } from '@apollo/client';
import { aiLimitObserver } from '@duncit/utils';

/**
 * Notices a response an AI usage limit stopped, whichever screen asked and
 * whatever it does with the failure, so the one dialog (AiLimitHost) can say
 * why and take a request for more.
 */
export const aiLimitLink = new ApolloLink((operation, forward) => new Observable((observer) => forward(operation).subscribe(aiLimitObserver(observer))));
