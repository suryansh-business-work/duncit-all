// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { mountCodeClock } from '../../src/widgets/venue-kit-code-clock';

describe('mountCodeClock', () => {
  it('shows the expiry under the note in the shipped words, for a form with no send button', () => {
    document.body.innerHTML = '<div><p class="note"></p></div>';
    const note = document.querySelector('p') as HTMLElement;
    const clock = mountCodeClock(note, null);
    const line = note.nextElementSibling as HTMLElement;
    expect(line.className).toBe('note');
    expect(line.textContent).toBe('');
    clock.sent({ expires_in_minutes: 5, resend_after_seconds: 30 });
    expect(line.textContent).toBe('Code expires in 5:00');
    clock.clear();
    expect(line.textContent).toBe('');
  });
});
