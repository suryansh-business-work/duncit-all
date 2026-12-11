import { makeGstRegistrationSchema, type GstRegistrationValues } from '@duncit/forms/schemas';
import { defineDemo } from '../../types';

/** Finance → Default Deductions → GST: the switch, the GSTIN and the rate, checked by the server's rules. */
export const gstRegistrationDemo = defineDemo<GstRegistrationValues>({
  id: 'gst-registration',
  title: "Duncit's GST registration — the switch, the GSTIN and the rate Finance sets",
  note:
    'Clear the GSTIN while registered is true and the form refuses to turn GST on. Set registered to false and a blank GSTIN is fine — no GST is charged then. Type the GSTIN in lower case and it comes back upper-cased, as the server stores it.',
  mock: { registered: true, gstin: '27aaaaa0000a1z5', gst_pct: '18' },
  compute: (mock) => {
    const result = makeGstRegistrationSchema((key: string) => key).safeParse(mock);
    return {
      Verdict: result.success ? result.data : result.error.issues.map((i) => `${i.path.join('.')} — ${i.message}`),
    };
  },
});
