import { mountCaptcha } from '@duncit/captcha';
import { el, svg } from '../el';
import type { Stage } from '../stage';

const REFRESH = {
  d: 'M17.65 6.35A8 8 0 1 0 19.73 14h-2.09A6 6 0 1 1 12 6a5.94 5.94 0 0 1 4.22 1.78L13 11h7V4z',
  fill: 'currentColor',
};

/** The human check, drawn by script: the same parts Captcha.astro renders, run by the same code. */
export function captcha(stage: Stage): HTMLElement {
  const { graphqlUrl, copy } = stage.settings;
  const words = copy.captcha;
  const id = stage.id('captcha');
  const root = el(
    'div',
    {
      class: 'wx-captcha',
      'data-captcha-root': true,
      'data-graphql': graphqlUrl,
      'data-msg-required': words.required,
      'data-msg-wrong': words.wrong,
      'data-msg-expired': words.expired,
      'data-msg-unavailable': words.unavailable,
    },
    el('span', { class: 'wx-label' }, words.title),
    el(
      'div',
      { class: 'wx-captcha-row' },
      el('img', { class: 'wx-captcha-image', 'data-captcha-image': true, alt: words.imageAlt, width: 180, height: 60 }),
      el('button', { type: 'button', class: 'wx-captcha-refresh', 'data-captcha-refresh': true, 'aria-label': words.refresh }, svg('0 0 24 24', REFRESH)),
      el(
        'div',
        { class: 'wx-captcha-entry' },
        el('label', { class: 'wx-label', for: id }, words.label),
        el('input', { id, class: 'wx-input', name: 'captcha_answer', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 8 })
      )
    ),
    el('input', { type: 'hidden', name: 'captcha_token', 'data-captcha-token': true, value: '' }),
    el('p', { class: 'wx-hint' }, words.hint),
    el('p', { class: 'wx-error', 'data-captcha-error': true, role: 'alert' })
  );
  stage.bag.add(mountCaptcha(root));
  return root;
}
