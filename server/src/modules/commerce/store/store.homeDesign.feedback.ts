import { isTestServer } from '@config/url-configs';
import { StoreFeedbackModel } from './storeFeedback.model';

/** Made-up words for looking at the design. They are marked SAMPLE, on the page too. */
const SAMPLES = [
  { name: 'Sample shopper 1', rating: 5, comment: 'The harness fits well and my dog no longer slips out of it. Walks are calmer now.' },
  { name: 'Sample shopper 2', rating: 5, comment: 'My cat is fussy and still finished the bowl. The pack is easy to close too.' },
  { name: 'Sample shopper 3', rating: 4, comment: 'Delivery came on the day it said. The wipes are soft and there is no strong smell.' },
  { name: 'Sample shopper 4', rating: 5, comment: 'We found the store through a pet pod. The bandana gets a compliment every time.' },
] as const;

/** Gives a development or staging store a few reviews to look at. Production gets none: its reviews come from customers. */
export async function seedSampleFeedback() {
  if (!(await isTestServer()) || (await StoreFeedbackModel.exists({}))) return;
  await StoreFeedbackModel.create(SAMPLES.map((sample) => ({ ...sample, source: 'SAMPLE', status: 'APPROVED' })));
}
