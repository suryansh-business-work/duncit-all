import { el } from '../el';
import { place } from '../flow';
import { countdown } from '../parts/countdown';
import { leadForm } from '../parts/form';
import { image, picture } from '../parts/picture';
import { body, buttons, eyebrow, heading, headingId } from '../parts/words';
import type { Draw, Stage } from '../stage';
import type { WxSection } from '../types';
import { flag, sections, text } from '../values';

function section({ heading: title, body: words, image_url }: WxSection): HTMLElement {
  const media = image(image_url, '', 'wx-img');
  return el(
    'section',
    { class: 'wx-landing-section', 'data-wx-media': media ? 'SIDE' : 'NONE' },
    media ? el('div', { class: 'wx-media' }, media) : null,
    el('div', { class: 'wx-words' }, title ? el('h2', { class: 'wx-heading' }, title) : null, words ? el('p', { class: 'wx-body' }, words) : null)
  );
}

/** The tab says what the page is about for as long as it is shown. */
function nameTab(stage: Stage): void {
  const title = text(stage.values, 'page_seo_title');
  if (!title) return;
  const before = document.title;
  document.title = title;
  stage.bag.add(() => {
    document.title = before;
  });
}

/** A page of its own inside the website's header and footer, for a campaign or an occasion. */
export const landingPage: Draw = (stage) => {
  const media = picture(stage, { className: 'wx-media', eager: true });
  const top = el(
    'div',
    { class: 'wx-landing-top', 'data-wx-media': media ? 'SIDE' : 'NONE' },
    el('div', { class: 'wx-words' }, eyebrow(stage), heading(stage, 'h1'), body(stage), countdown(stage), buttons(stage)),
    media
  );
  const form = flag(stage.values, 'show_form') ? el('div', { class: 'wx-landing-form' }, leadForm(stage)) : null;
  const root = el('article', { class: 'wx wx-landing', 'data-wx-theme': 'SITE', 'aria-labelledby': headingId(stage) }, top, form, ...sections(stage.values).map(section));
  nameTab(stage);
  return place(stage, root);
};
