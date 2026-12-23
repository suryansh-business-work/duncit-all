/**
 * The one stylesheet of the renderer. Plain CSS, because this package sits
 * outside every site's Tailwind scan; every value is a custom property, and the
 * site's own tokens are used wherever it has them. It is put on the page with
 * the first thing that is drawn and taken off with the last.
 */

import { BANNER_STYLES } from './stylesheet-banners';

const TOKENS = `
.wx,.wx-decor,.wx-pause,.wx-ribbon{
  --wx-brand:#F82C2E;--wx-brand-deep:#B3171A;--wx-dark:#16131A;--wx-light:#FFFFFF;--wx-pale:#F5F2F7;
  --wx-bg:var(--color-surface,#FFFFFF);--wx-ink:var(--color-ink,#16131A);--wx-soft:var(--color-ink-soft,#4B4651);
  --wx-line:color-mix(in srgb,var(--wx-ink) 16%,transparent);
  --wx-btn:var(--color-primary,#F82C2E);--wx-btn-ink:var(--wx-on-primary,var(--wx-site-on-primary,#000000));
  --wx-chip:var(--wx-ink);--wx-chip-ink:var(--wx-bg);--wx-focus:#1A73E8;--wx-error:#B3171A;
  --wx-space:1rem;--wx-gap:.75rem;--wx-target:44px;
  --wx-radius:var(--radius-card,1.75rem);--wx-radius-small:.875rem;--wx-radius-full:999px;
  --wx-shadow:var(--shadow-lift,0 30px 80px -20px rgba(22,19,26,.35));
  --wx-head:var(--font-head,system-ui,sans-serif);--wx-text:var(--font-body,system-ui,sans-serif);
  --wx-ease:cubic-bezier(.22,1,.36,1)}
.wx[data-wx-theme='LIGHT']{--wx-bg:var(--wx-light);--wx-ink:var(--wx-dark);--wx-soft:#4B4651;--wx-btn:var(--wx-dark);--wx-btn-ink:var(--wx-light)}
.wx[data-wx-theme='DARK']{--wx-bg:var(--wx-dark);--wx-ink:var(--wx-pale);--wx-soft:#C9C3D1;--wx-btn:var(--wx-light);--wx-btn-ink:#000000;--wx-error:#FFB4B4}
.wx[data-wx-theme='BRAND']{--wx-bg:var(--wx-brand-deep);--wx-ink:var(--wx-light);--wx-soft:var(--wx-light);--wx-btn:var(--wx-light);--wx-btn-ink:#000000;--wx-error:var(--wx-light)}
.wx[data-wx-theme='BRAND_LARGE']{--wx-bg:var(--wx-brand);--wx-ink:var(--wx-light);--wx-soft:var(--wx-light);--wx-btn:var(--wx-light);--wx-btn-ink:#000000;--wx-chip-ink:#000000}
.wx[data-wx-theme='CUSTOM']{--wx-error:var(--wx-ink)}
:root[data-theme='dark'] .wx[data-wx-theme='SITE']{--wx-error:#FFB4B4}
`;

const PARTS = `
.wx,.wx *{box-sizing:border-box}
.wx{background:var(--wx-bg);color:var(--wx-ink);font:400 1rem/1.55 var(--wx-text)}
.wx [hidden]{display:none}
.wx-heading{margin:0;font:800 1.5rem/1.12 var(--wx-head);letter-spacing:-.02em;overflow-wrap:anywhere;color:inherit}
.wx-eyebrow{margin:0 0 .5rem;font:800 .8125rem/1.3 var(--wx-head);letter-spacing:.08em;color:var(--wx-soft)}
.wx-body{margin:.75rem 0 0;max-width:60ch;color:var(--wx-soft);white-space:pre-line;overflow-wrap:anywhere}
.wx-badge{display:inline-block;margin:0 0 .75rem;padding:.25rem .75rem;border-radius:var(--wx-radius-full);background:var(--wx-chip);color:var(--wx-chip-ink);font:800 .8125rem/1.4 var(--wx-head)}
.wx-buttons{display:flex;flex-wrap:wrap;gap:var(--wx-gap);margin-top:1.5rem}
.wx-btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--wx-target);padding:.5rem 1.5rem;border:2px solid var(--wx-btn);border-radius:var(--wx-radius-full);background:var(--wx-btn);color:var(--wx-btn-ink);font:800 1rem/1.2 var(--wx-head);text-decoration:none;text-align:center;cursor:pointer}
.wx-btn:hover{filter:brightness(.94)}
.wx-btn:disabled{opacity:.6;cursor:default}
.wx-btn-quiet{border-color:currentColor;background:transparent;color:var(--wx-ink)}
.wx-close{display:inline-grid;place-items:center;flex:none;width:var(--wx-target);height:var(--wx-target);padding:0;border:0;border-radius:var(--wx-radius-full);background:transparent;color:inherit;cursor:pointer}
.wx-close svg{width:20px;height:20px}
.wx :focus-visible,.wx-pause:focus-visible{outline:3px solid var(--wx-focus);outline-offset:2px;box-shadow:0 0 0 2px var(--wx-light)}
.wx-img{display:block;width:100%;height:100%;object-fit:cover}
.wx-timer{display:inline-flex;flex-wrap:wrap;gap:.5rem;margin-top:1.25rem;font-variant-numeric:tabular-nums}
.wx-unit{display:inline-flex;flex-direction:column;align-items:center;min-width:4rem;padding:.5rem;border:1px solid var(--wx-line);border-radius:var(--wx-radius-small)}
.wx-number{font:800 1.5rem/1.1 var(--wx-head)}
.wx-unit-name{font-size:.8125rem}
.wx-timer-end{font:800 1.125rem/1.3 var(--wx-head)}
.wx-video-frame{position:relative;aspect-ratio:16/9;border-radius:var(--wx-radius-small);overflow:hidden;background:var(--wx-dark)}
.wx-video{display:block;width:100%;height:100%;object-fit:cover}
.wx-video-toggle{position:absolute;right:.5rem;bottom:.5rem;display:grid;place-items:center;width:var(--wx-target);height:var(--wx-target);border:0;border-radius:var(--wx-radius-full);background:var(--wx-dark);color:var(--wx-light);cursor:pointer}
.wx-video-toggle svg,.wx-pause svg{width:22px;height:22px}
.wx-transcript{margin-top:.75rem}
.wx-transcript summary{min-height:var(--wx-target);display:flex;align-items:center;cursor:pointer;font-weight:700}
.wx-transcript p{margin:0;white-space:pre-line}
`;

const FLOW = `
.wx-bar{position:relative;display:flex;align-items:center;gap:.25rem;min-height:var(--wx-target);padding:0 var(--wx-space)}
.wx-bar[data-wx-sticky]{position:sticky;top:0;z-index:29}
.wx-bar-inner{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.125rem .75rem;padding:.375rem 0;text-align:center}
.wx-bar[data-wx-align='LEFT'] .wx-bar-inner{justify-content:flex-start;text-align:left}
.wx-bar[data-wx-align='RIGHT'] .wx-bar-inner{justify-content:flex-end;text-align:right}
.wx-bar .wx-heading{font:700 .9375rem/1.35 var(--wx-text);letter-spacing:0}
.wx-bar .wx-badge{margin:0}
.wx-bar .wx-timer{margin:0;gap:.5rem}
.wx-bar .wx-unit{flex-direction:row;align-items:baseline;gap:.25rem;min-width:0;padding:0;border:0}
.wx-bar .wx-number{font-size:1rem}
.wx-bar-link{display:inline-flex;align-items:center;min-height:32px;padding:0 .25rem;color:inherit;font:800 .9375rem/1.3 var(--wx-head);text-decoration:underline;text-underline-offset:3px}
.wx-strip-marks{display:inline-block;flex:none;width:20px;height:20px}
.wx-strip-marks svg{display:block;width:100%;height:100%}
.wx-banner,.wx-inline-cta,.wx-greeting,.wx-illustration{width:calc(100% - 2*var(--wx-flow-inline,1rem));max-width:var(--wx-flow-max,72rem);margin:var(--wx-flow-gap,.75rem) auto 0}
.wx-banner{position:relative;isolation:isolate;display:grid;gap:1.5rem;align-items:center;padding:clamp(1.5rem,4vw,3rem);border-radius:var(--wx-radius);overflow:hidden}
.wx-banner>.wx-close{position:absolute;top:.5rem;right:.5rem;background:var(--wx-bg)}
.wx-banner:has(>.wx-close)>.wx-words{padding-right:2rem}
.wx-banner .wx-heading{font-size:clamp(1.5rem,3.4vw,2.5rem)}
.wx-banner>.wx-media{border-radius:var(--wx-radius-small);overflow:hidden}
.wx-banner>picture.wx-media{aspect-ratio:4/3}
.wx[data-wx-align='CENTER'] .wx-words{text-align:center}
.wx[data-wx-align='CENTER'] .wx-buttons{justify-content:center}
.wx[data-wx-align='CENTER'] .wx-body{margin-inline:auto}
.wx[data-wx-align='RIGHT'] .wx-words{text-align:right}
.wx[data-wx-align='RIGHT'] .wx-buttons{justify-content:flex-end}
.wx[data-wx-align='RIGHT'] .wx-body{margin-left:auto}
.wx[data-wx-media='TOP']>picture.wx-media{aspect-ratio:21/9}
.wx[data-wx-media='BACKGROUND']>.wx-media{position:absolute;inset:0;z-index:-2;aspect-ratio:auto;border-radius:0}
.wx[data-wx-media='BACKGROUND']::before{content:'';position:absolute;inset:0;z-index:-1;background:color-mix(in srgb,var(--wx-bg) 84%,transparent)}
.wx-inline-cta{display:flex;align-items:center;justify-content:center;gap:.5rem;padding:1rem;border-radius:var(--wx-radius)}
.wx-greeting{padding:1rem;border-radius:var(--wx-radius);text-align:center}
.wx-greeting[data-wx-align='LEFT']{text-align:left}
.wx-greeting[data-wx-align='RIGHT']{text-align:right}
.wx-illustration{background:transparent}
.wx-illustration-picture{display:block;aspect-ratio:21/9;border-radius:var(--wx-radius);overflow:hidden}
.wx-hero-frame{padding:var(--wx-hero-margin,0)}
.wx-hero{position:relative;isolation:isolate;display:grid;gap:2rem;align-items:center;align-content:center;min-height:var(--wx-hero-height,0);padding:calc(var(--wx-hero-top,0px) + 2.5rem) clamp(1.25rem,5vw,4rem) 3rem;border-radius:var(--radius-panel,2.25rem);overflow:hidden}
.wx-hero .wx-heading{font-size:clamp(2.25rem,6vw,4.75rem);line-height:1.02;letter-spacing:-.035em}
.wx-hero .wx-body{font-size:clamp(1.0625rem,1.6vw,1.25rem)}
.wx-hero>.wx-media{border-radius:var(--wx-radius);overflow:hidden}
.wx-hero>picture.wx-media{aspect-ratio:4/3}
.wx-landing{display:grid;gap:clamp(2rem,6vw,4rem);width:min(100%,72rem);margin-inline:auto;background:transparent}
.wx-landing-top,.wx-landing-section{display:grid;gap:2rem;align-items:center}
.wx-landing-top .wx-heading{font-size:clamp(2.25rem,6vw,4.5rem);line-height:1.04}
.wx-landing .wx-media{display:block;aspect-ratio:4/3;border-radius:var(--wx-radius);overflow:hidden}
.wx-landing-section .wx-heading{font-size:clamp(1.5rem,3vw,2.25rem)}
.wx-landing-form .wx-form{margin-top:0}
.wx-landing-form{width:100%;max-width:44rem;padding:clamp(1.25rem,4vw,2.5rem);border-radius:var(--wx-radius);background:var(--wx-bg);border:1px solid var(--wx-line)}
.wx[data-wx-media='RIGHT']>.wx-media{order:2}
@media (min-width:1024px){
.wx-banner:is([data-wx-media='RIGHT'],[data-wx-media='LEFT']),.wx-hero:is([data-wx-media='RIGHT'],[data-wx-media='LEFT']),.wx-landing [data-wx-media='SIDE']{grid-template-columns:1.15fr .85fr}
.wx-landing-section:nth-of-type(even)>.wx-media{order:2}
}
`;

const OVER = `
.wx-dialog{position:fixed;inset:0;margin:auto;padding:0;border:0;width:min(92vw,var(--wx-dialog,34rem));max-width:none;max-height:min(90vh,56rem);overflow:auto;overscroll-behavior:contain;border-radius:var(--wx-radius);box-shadow:var(--wx-shadow)}
.wx-dialog[data-wx-size='SMALL']{--wx-dialog:24rem}
.wx-dialog[data-wx-size='LARGE']{--wx-dialog:46rem}
.wx-dialog::backdrop{background:rgba(16,14,20,.64)}
.wx-dialog>.wx-close{position:sticky;top:.5rem;z-index:1;display:grid;margin:.5rem .5rem calc(-1*(var(--wx-target) + .5rem)) auto;background:var(--wx-bg);color:var(--wx-ink)}
.wx-dialog>.wx-media{display:block;aspect-ratio:16/9}
.wx-dialog>.wx-words{padding:clamp(1.5rem,5vw,2.5rem)}
.wx-dialog .wx-close+.wx-words{padding-top:3.75rem}
.wx-takeover{width:100vw;height:100vh;height:100dvh;max-height:none;border-radius:0}
.wx-takeover[open]{display:flex;flex-direction:column}
.wx-takeover>.wx-words{margin-block:auto}
.wx-takeover .wx-heading{font-size:clamp(2rem,6vw,4rem)}
.wx-takeover>.wx-media{aspect-ratio:auto;height:min(40vh,24rem)}
.wx-takeover>.wx-words{width:100%;max-width:56rem;margin-inline:auto}
.wx-float{position:fixed;z-index:38;right:1rem;bottom:calc(1rem + env(safe-area-inset-bottom,0px));translate:0 calc(-1*var(--wx-bottom-right,0px));box-shadow:var(--wx-shadow);transition:translate 250ms var(--wx-ease)}
.wx-float[data-wx-corner='BOTTOM_LEFT']{right:auto;left:1rem;translate:0 calc(-1*var(--wx-bottom-left,0px))}
.wx-float-button{display:flex;align-items:center;padding:.25rem;border-radius:var(--wx-radius-full)}
.wx-card{width:min(22rem,calc(100vw - 2rem));border-radius:var(--wx-radius);overflow:hidden}
.wx-card>.wx-media{display:block;aspect-ratio:16/9}
.wx-card>.wx-words{padding:1.25rem 3rem 1.25rem 1.25rem}
.wx-card>.wx-media+.wx-words{padding-right:1.25rem}
.wx-card .wx-btn{margin-top:1rem}
.wx-card>.wx-close{position:absolute;top:.375rem;right:.375rem;background:var(--wx-bg);color:var(--wx-ink)}
.wx-sticky{position:fixed;z-index:37;left:0;right:0;bottom:0;translate:0 calc(-1*var(--wx-bottom-bar,0px));display:flex;align-items:center;justify-content:center;gap:.25rem 1rem;padding:.5rem 1rem calc(.5rem + env(safe-area-inset-bottom,0px));box-shadow:0 -8px 24px rgba(22,19,26,.18)}
.wx-sticky .wx-btn{flex:none}
.wx-sticky-words{display:flex;flex-wrap:wrap;align-items:center;gap:.125rem .75rem;min-width:0}
.wx-sticky .wx-heading{font:700 1rem/1.35 var(--wx-text);letter-spacing:0}
.wx-sticky .wx-badge,.wx-sticky .wx-timer{margin:0}
.wx-sticky .wx-unit{flex-direction:row;align-items:baseline;gap:.25rem;min-width:0;padding:0;border:0}
.wx-sticky .wx-number{font-size:1rem}
.wx-form{display:grid;gap:1rem;margin-top:1.25rem;text-align:left}
.wx-field{display:grid;gap:.375rem}
.wx-label{font-weight:700;font-size:.9375rem}
.wx-input{width:100%;min-height:var(--wx-target);padding:.625rem .875rem;border:1px solid color-mix(in srgb,var(--wx-ink) 56%,transparent);border-radius:var(--wx-radius-small);background:var(--wx-light);color:var(--wx-dark);font:400 1rem/1.4 var(--wx-text)}
.wx-input[aria-invalid='true']{border-color:var(--wx-error);border-width:2px}
.wx-error{margin:0;min-height:1.25rem;font-size:.875rem;font-weight:700;color:var(--wx-error)}
.wx-error:empty{min-height:0}
.wx-hint{margin:0;font-size:.875rem;color:var(--wx-soft)}
.wx-consent{display:flex;align-items:flex-start;gap:.75rem;min-height:var(--wx-target);padding-top:.625rem;cursor:pointer}
.wx-check{flex:none;width:24px;height:24px;margin:0;accent-color:var(--wx-dark)}
.wx-captcha{display:grid;gap:.5rem}
.wx-captcha-row{display:flex;flex-wrap:wrap;align-items:flex-end;gap:.5rem}
.wx-captcha-image{display:block;width:180px;height:60px;border-radius:var(--wx-radius-small);background:var(--wx-pale)}
.wx-captcha-refresh{display:grid;place-items:center;width:var(--wx-target);height:var(--wx-target);border:1px solid currentColor;border-radius:var(--wx-radius-full);background:transparent;color:inherit;cursor:pointer}
.wx-captcha-refresh svg{width:18px;height:18px}
.wx-captcha-entry{flex:1 1 10rem;min-width:0}
.wx-form-done{padding:1.5rem;border:1px solid var(--wx-line);border-radius:var(--wx-radius-small)}
.wx-form-done-heading{margin:0;font:800 1.25rem/1.25 var(--wx-head)}
`;

const DECOR = `
.wx-decor{pointer-events:none}
.wx-decor img,.wx-decor canvas{display:block}
.wx-sky{position:fixed;inset:0;z-index:25}
.wx-canvas{width:100%;height:100%}
[data-wx-anchor='HEADER']{isolation:isolate}
.wx-garland{position:absolute;z-index:1;top:calc(100% - 4px);left:2rem;right:2rem;height:56px;overflow:hidden}
.wx-garland[data-wx-garland='SPIDER_WEB']{height:128px}
.wx-header-art{position:absolute;inset:0;z-index:-1;border-radius:inherit;overflow:hidden}
.wx-header-art picture{position:absolute;top:0;bottom:0;left:0;width:min(28%,11rem)}
.wx-header-art .wx-header-art-right{left:auto;right:0;transform:scaleX(-1)}
.wx-header-art[data-wx-side='LEFT'] .wx-header-art-right,.wx-header-art[data-wx-side='RIGHT'] .wx-header-art-left{display:none}
.wx-header-art .wx-img{object-fit:contain;object-position:left center;opacity:.9}
.wx-background{position:fixed;inset:0;z-index:20;opacity:.22;mix-blend-mode:multiply}
:root[data-theme='dark'] .wx-background{mix-blend-mode:screen}
.wx-background[data-wx-wash='GLOW_TOP']{background:linear-gradient(to bottom,var(--wx-wash,transparent),transparent 40%)}
.wx-background[data-wx-wash='VIGNETTE']{background:radial-gradient(ellipse at center,transparent 52%,var(--wx-wash,transparent))}
.wx-background[data-wx-wash='FOG']{background:radial-gradient(ellipse at 20% 100%,var(--wx-wash,transparent),transparent 46%),radial-gradient(ellipse at 80% 104%,var(--wx-wash,transparent),transparent 52%)}
.wx-background-art{position:absolute;inset:0}
.wx-footer-art{width:100%;height:clamp(40px,8vw,96px);overflow:hidden}
.wx-footer-art .wx-img{object-position:center bottom}
.wx-corner{position:fixed;z-index:24;width:clamp(72px,10vw,140px);height:auto}
.wx-corner[data-wx-corner^='TOP']{top:var(--wx-top,0px)}
.wx-corner[data-wx-corner^='BOTTOM']{bottom:var(--wx-bottom-base,0px)}
.wx-corner[data-wx-corner$='LEFT']{left:0}
.wx-corner[data-wx-corner$='RIGHT']{right:0;transform:scaleX(-1)}
.wx-corner[data-wx-corner='BOTTOM_LEFT']{transform:scaleY(-1)}
.wx-corner[data-wx-corner='BOTTOM_RIGHT']{transform:scale(-1,-1)}
.wx-icons{display:flex;justify-content:center;gap:clamp(.5rem,2vw,1.25rem);height:28px;margin:.5rem 0}
.wx-icon{width:28px;height:28px}
.wx-icon svg{display:block;width:100%;height:100%}
.wx-icons[data-wx-place='HERO']{position:absolute;left:0;right:0;bottom:1rem;margin:0}
.wx-hero-art{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit}
.wx-hero-art::after{content:'';position:absolute;inset:0;background:color-mix(in srgb,var(--color-frame,#100E14) 66%,transparent)}
.wx-hero>.wx-hero-art{opacity:.3}
.wx-hero>.wx-hero-art::after{content:none}
.wx-logo-badge{position:absolute;z-index:2;top:calc(100% - .75rem);left:3.5rem;max-width:min(12rem,50vw);padding:.125rem .625rem;border-radius:var(--wx-radius-full);font:800 .75rem/1.5 var(--wx-head);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
[data-wx-logo]>:not(.wx-logo){display:none}
.wx-logo{object-fit:contain;object-position:left center}
:root[data-theme='dark'] .wx-logo[data-wx-mode='light'],:root:not([data-theme='dark']) .wx-logo[data-wx-mode='dark']{display:none}
.wx-pause{position:fixed;z-index:38;left:1rem;bottom:calc(1rem + env(safe-area-inset-bottom,0px));translate:0 calc(-1*var(--wx-bottom-base,0px));display:grid;place-items:center;width:var(--wx-target);height:var(--wx-target);border:1px solid var(--wx-line);border-radius:var(--wx-radius-full);background:var(--wx-bg);color:var(--wx-ink);cursor:pointer}
.wx-ribbon{position:fixed;z-index:2147483001;top:0;left:50%;transform:translateX(-50%);padding:.25rem 1rem;border-radius:0 0 .75rem .75rem;background:var(--wx-dark);color:var(--wx-light);font:800 .8125rem/1.5 var(--wx-head);pointer-events:none}
[data-wx-highlight]{outline:3px solid #1A73E8;outline-offset:3px}
@media (max-width:767px){.wx-corner{display:none}.wx-bar .wx-heading,.wx-bar-link{font-size:.875rem}.wx-card>.wx-media{aspect-ratio:21/9}.wx-sticky{gap:.25rem .5rem;padding-inline:.75rem}.wx-sticky .wx-btn{padding-inline:1rem;font-size:.9375rem}}
@media (prefers-reduced-motion:no-preference){
.wx-float,.wx-sticky,.wx-dialog[open]{animation:wx-rise 350ms var(--wx-ease) both}
@keyframes wx-rise{from{opacity:0;transform:translateY(16px)}}
}
@media (prefers-reduced-motion:reduce){.wx-float{transition:none}}
@media print{.wx-float,.wx-sticky,.wx-dialog,.wx-decor,.wx-pause,.wx-ribbon{display:none}}
`;

export const STYLESHEET = TOKENS + PARTS + FLOW + OVER + DECOR + BANNER_STYLES;
