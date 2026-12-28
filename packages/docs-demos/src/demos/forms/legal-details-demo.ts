import { makeLegalDetailsSchema, missingLegalDetails, toLegalDetailsValues } from '@duncit/forms/schemas';
import { defineDemo } from '../../types';

/** Legal → company details, and Ecomm → Legal → Business & officer: one set of rules, two separate records. */
export const legalDetailsDemo = defineDemo<Record<string, string>>({
  id: 'legal-details',
  title: 'Published legal details — what is still missing, and what is refused',
  note:
    'A blank required detail is listed as missing because the public page shows nothing for it. A GSTIN or phone number in the wrong shape is refused; a blank GSTIN is fine while the business is not registered. The values here are made up.',
  mock: {
    legal_name: 'Example Company',
    entity_type: '',
    registration_no: '',
    gstin: '',
    registered_address: '',
    business_address: '',
    support_email: 'help@example.com',
    support_phone: '12',
  },
  compute: (mock) => {
    const result = makeLegalDetailsSchema((key: string) => key, 'entity').safeParse(toLegalDetailsValues('entity', mock));
    return {
      Missing: missingLegalDetails('entity', mock),
      Verdict: result.success ? 'accepted' : result.error.issues.map((i) => `${i.path.join('.')} — ${i.message}`),
    };
  },
});
