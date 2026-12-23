/**
 * Website portal › Banners: the offer strip and the page banner. Each theme is
 * a pair of tokens with white words that clear WCAG AA 4.5:1 on every colour
 * of the fill; the hues are the design system's (@duncit/theme tokens.semantic)
 * and the brand's own red. SITE wears the website's own colours.
 */

const THEMES = `
.wx-offer,.wx-page-banner{
  --wx-th-success:#137333;--wx-th-warning:#a14e06;--wx-th-info:#1d4ed8;--wx-th-secondary:#7c3aed;
  --wx-fill:var(--wx-brand-deep);--wx-fill-to:var(--wx-brand-deep);--wx-on-fill:var(--wx-light)}
.wx-offer[data-wx-theme='SUNSET'],.wx-page-banner[data-wx-theme='SUNSET']{--wx-fill:var(--wx-brand-deep);--wx-fill-to:var(--wx-th-warning)}
.wx-offer[data-wx-theme='ROYAL'],.wx-page-banner[data-wx-theme='ROYAL']{--wx-fill:var(--wx-th-secondary);--wx-fill-to:var(--wx-brand-deep)}
.wx-offer[data-wx-theme='OCEAN'],.wx-page-banner[data-wx-theme='OCEAN']{--wx-fill:var(--wx-th-info);--wx-fill-to:var(--wx-th-secondary)}
.wx-offer[data-wx-theme='FOREST'],.wx-page-banner[data-wx-theme='FOREST']{--wx-fill:var(--wx-th-success);--wx-fill-to:var(--wx-th-success)}
.wx-offer[data-wx-theme='GOLD'],.wx-page-banner[data-wx-theme='GOLD']{--wx-fill:var(--wx-th-warning);--wx-fill-to:var(--wx-th-warning)}
.wx-offer[data-wx-theme='MIDNIGHT'],.wx-page-banner[data-wx-theme='MIDNIGHT']{--wx-fill:var(--wx-dark);--wx-fill-to:var(--wx-dark)}
.wx-offer[data-wx-theme='SITE'],.wx-page-banner[data-wx-theme='SITE']{--wx-fill:var(--wx-bg);--wx-fill-to:var(--wx-bg);--wx-on-fill:var(--wx-ink)}
`;

const STRIP = `
.wx-offer{position:relative;display:flex;align-items:center;min-height:var(--wx-target);padding:0 .25rem 0 var(--wx-space);overflow:hidden;background:linear-gradient(90deg,var(--wx-fill),var(--wx-fill-to));color:var(--wx-on-fill);font:700 .9375rem/1.35 var(--wx-text)}
.wx-offer+.wx-offer{border-top:1px solid color-mix(in srgb,var(--wx-on-fill) 24%,transparent)}
.wx-offer-viewport{flex:1;min-width:0;overflow:hidden}
.wx-offer-track{display:flex;justify-content:center}
.wx-offer-run{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.25rem .75rem;padding:.375rem .5rem;text-align:center}
.wx-offer-icon{flex:none;width:20px;height:20px}
.wx-offer a{display:inline-flex;align-items:center;min-height:32px;color:inherit;text-underline-offset:3px}
.wx-offer-link{font:800 .9375rem/1.3 var(--wx-head);text-decoration:underline}
.wx-offer-textlink{text-decoration:none}
.wx-offer-textlink:hover{text-decoration:underline}
.wx-offer-terms{font-size:.8125rem;font-weight:600;text-decoration:underline;opacity:.92}
.wx-offer .wx-close,.wx-offer-pause{flex:none;width:36px;height:36px}
.wx-offer-pause{display:inline-grid;place-items:center;padding:0;border:0;border-radius:var(--wx-radius-full);background:transparent;color:inherit;cursor:pointer}
.wx-offer-pause svg{width:18px;height:18px}
.wx-offer[data-wx-animation='MARQUEE'] .wx-offer-track{justify-content:flex-start;width:max-content}
.wx-offer[data-wx-animation='MARQUEE'] .wx-offer-run{flex-wrap:nowrap;white-space:nowrap;padding-inline:2.5rem}
@media (prefers-reduced-motion:no-preference){
.wx-offer[data-wx-animation='MARQUEE'] .wx-offer-track{animation:wx-marquee var(--wx-marquee-time,22s) linear infinite}
.wx-offer[data-wx-speed='SLOW']{--wx-marquee-time:34s}
.wx-offer[data-wx-speed='FAST']{--wx-marquee-time:12s}
.wx-offer[data-wx-direction='RIGHT'] .wx-offer-track{animation-direction:reverse}
.wx-offer[data-wx-paused] .wx-offer-track,.wx-offer:hover .wx-offer-track,.wx-offer:focus-within .wx-offer-track{animation-play-state:paused}
.wx-offer[data-wx-animation='PULSE'] .wx-offer-run{animation:wx-pulse 2.4s ease-in-out infinite}
.wx-offer[data-wx-animation='BOUNCE'] .wx-offer-icon{animation:wx-bounce 1.6s ease-in-out infinite}
.wx-offer[data-wx-animation='SHINE']::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,color-mix(in srgb,var(--wx-light) 28%,transparent) 50%,transparent 70%);transform:translateX(-100%);animation:wx-shine 3.2s ease-in-out infinite;pointer-events:none}
@keyframes wx-marquee{to{transform:translateX(-50%)}}
@keyframes wx-pulse{50%{transform:scale(1.03)}}
@keyframes wx-bounce{50%{transform:translateY(-3px)}}
@keyframes wx-shine{60%,100%{transform:translateX(100%)}}
}
@media (max-width:767px){.wx-offer{font-size:.875rem}}
`;

const PAGE = `
.wx-page-banner{position:relative;width:calc(100% - 2*var(--wx-flow-inline,1rem));max-width:var(--wx-flow-max,72rem);margin:var(--wx-flow-gap,1rem) auto;border-radius:var(--wx-radius);overflow:hidden;background:linear-gradient(120deg,var(--wx-fill),var(--wx-fill-to));color:var(--wx-on-fill)}
.wx-page-banner>.wx-words{padding:clamp(1.25rem,4vw,2.5rem);text-align:center}
.wx-page-banner .wx-heading{font-size:clamp(1.375rem,3vw,2.25rem)}
.wx-page-banner .wx-body{margin-inline:auto;color:inherit;opacity:.94}
.wx-page-banner .wx-btn{margin-top:1.25rem;--wx-btn:var(--wx-light);--wx-btn-ink:#000000}
.wx-page-banner[data-wx-theme='SITE'] .wx-btn{--wx-btn:var(--color-primary,var(--wx-brand));--wx-btn-ink:var(--wx-on-primary,var(--wx-light))}
.wx-page-banner:has(>.wx-close)>.wx-words{padding-inline:3rem}
.wx-page-banner>.wx-close{position:absolute;top:.5rem;right:.5rem;background:color-mix(in srgb,var(--wx-dark) 40%,transparent);color:var(--wx-light)}
.wx-page-banner-art{background:transparent}
.wx-page-art,.wx-page-artlink{display:block}
.wx-page-art .wx-img{height:auto;aspect-ratio:auto}
`;

export const BANNER_STYLES = THEMES + STRIP + PAGE;
