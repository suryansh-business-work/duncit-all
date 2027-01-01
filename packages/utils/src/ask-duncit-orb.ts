/**
 * Ask Duncit's orb, shared by mWeb (an iframe) and the app (a WebView): both
 * show the SAME self-contained page, so the two can never move differently.
 * The page is told what the assistant is doing and animates to match: resting,
 * hearing the person, thinking, or writing its answer.
 */
import { ASK_ORB_SHADER } from './ask-duncit-orb-shader';

export type AskOrbState = 'idle' | 'listen' | 'think' | 'write';

/** The theme's own colours, as `#rgb` or `#rrggbb`. */
export interface AskOrbColors {
  primary: string;
  brand: string;
  info: string;
}

/** How each state moves: turn, fold and trail speeds, then the shader's shape. */
export const ASK_ORB_MOTION = {
  idle: { a: 0.22, b: 0.35, c: 0.35, wob: 0.12, core: 0.3, flow: 0.2, trail: 0.45, ripple: 0 },
  listen: { a: 0.45, b: 0.9, c: 1.5, wob: 1, core: 0.55, flow: 0.45, trail: 0.35, ripple: 1 },
  think: { a: 1.9, b: 1.5, c: 3, wob: 0.1, core: 0.75, flow: 0.7, trail: 1.5, ripple: 0 },
  write: { a: 3, b: 3.4, c: 5, wob: 0.28, core: 1, flow: 1, trail: 1.1, ripple: 0.25 },
} as const satisfies Record<AskOrbState, Record<string, number>>;

/** What the orb does while the person uses the microphone. */
export function askOrbVoiceState(phase: 'IDLE' | 'LISTENING' | 'READING'): AskOrbState {
  if (phase === 'LISTENING') return 'listen';
  return phase === 'READING' ? 'think' : 'idle';
}

/**
 * What the orb beside one answer is doing, or null when that answer is at rest
 * (it is then drawn still). Thinking covers the wait before the first word and
 * any step it runs; writing is the words arriving; reading aloud ripples.
 */
export function askOrbAnswerState(answer: Readonly<{
  streaming: boolean;
  hasText: boolean;
  runningStep: boolean;
  speaking: boolean;
}>): AskOrbState | null {
  if (answer.streaming) return !answer.hasText || answer.runningStep ? 'think' : 'write';
  return answer.speaking ? 'listen' : null;
}

/** A hex colour as the shader's 0–1 channels; anything else reads as mid grey. */
export function askOrbChannels(hex: string): [number, number, number] {
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(hex);
  const long = short ? short.slice(1).map((c) => c + c) : /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex)?.slice(1);
  if (!long) return [0.5, 0.5, 0.5];
  const [r = 0, g = 0, b = 0] = long.map((pair) => Number.parseInt(pair, 16) / 255);
  return [r, g, b];
}

/** The script that moves a loaded orb to another state (the app's WebView). */
export const askOrbStateScript = (state: AskOrbState): string =>
  `window.setOrbState&&window.setOrbState(${JSON.stringify(state)});true;`;

export interface AskOrbDocumentOptions {
  colors: AskOrbColors;
  /** The state it opens in. */
  state: AskOrbState;
  /** Room for the glow and ripples around the sphere; off for a small mark. */
  halo?: boolean;
  /** One still frame per state, for a person who asked for less motion. */
  still?: boolean;
}

const RUNNER = `(function(cfg){
var S=cfg.motion,cv=document.getElementById('o'),state=cfg.state,draw=null,now={},T={a:1,b:0,c:0},level=0,last=0;
for(var k in S[state])now[k]=S[state][k];
var still=cfg.still||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function settle(){for(var i=0;i<60;i++)draw(last+50);}
window.setOrbState=function(next){if(!S[next])return;state=next;if(still&&draw)settle();};
window.addEventListener('message',function(e){if(e.source===window.parent&&e.data&&e.data.askOrb)window.setOrbState(e.data.askOrb);});
var size=Math.max(Math.min(Math.round((cv.clientWidth||120)*Math.min(window.devicePixelRatio||1,2)),480),64);
cv.width=cv.height=size;
var gl=cv.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false});
if(!gl){cv.className='flat';return;}
function shader(type,src){var s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;}
var pr=gl.createProgram();
gl.attachShader(pr,shader(gl.VERTEX_SHADER,'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}'));
gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,cfg.shader));
gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){cv.className='flat';return;}
gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
var at=gl.getAttribLocation(pr,'v');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);
function u(n){return gl.getUniformLocation(pr,n);}
gl.uniform3fv(u('cA'),cfg.colors[0]);gl.uniform3fv(u('cB'),cfg.colors[1]);gl.uniform3fv(u('cC'),cfg.colors[2]);
gl.uniform2f(u('res'),size,size);gl.uniform1f(u('zoom'),cfg.zoom);gl.uniform1f(u('glow'),cfg.glow);gl.viewport(0,0,size,size);
draw=function(ms){
var dt=Math.min((ms-last)/1000||0,.05);last=ms;var to=S[state],e=1-Math.exp(-dt*7),v=ms/1000,k;
for(k in to)now[k]+=(to[k]-now[k])*e;
var voice=Math.max(0,Math.sin(v*2.1)*.5+.55)*Math.abs(Math.sin(v*9.3)*.6+Math.sin(v*14.7)*.4);
var goal=state==='listen'?voice:state==='write'?Math.abs(Math.sin(v*11))*.6:state==='idle'?.22+.22*Math.sin(v*1.5):.1;
level+=(goal-level)*(1-Math.exp(-dt*16));
T.a+=dt*now.a;T.b+=dt*now.b;T.c+=dt*now.c*.5;
gl.uniform1f(u('tA'),T.a);gl.uniform1f(u('tB'),T.b);gl.uniform1f(u('tC'),T.c);gl.uniform1f(u('level'),level);
['wob','core','flow','trail','ripple'].forEach(function(n){gl.uniform1f(u(n),now[n]);});
gl.drawArrays(gl.TRIANGLES,0,3);
if(!still)window.requestAnimationFrame(draw);};
if(still)settle();else window.requestAnimationFrame(draw);
})`;

/** The orb as a page of its own: transparent ground, nothing to load. */
export function askOrbDocument({ colors, state, halo = true, still = false }: Readonly<AskOrbDocumentOptions>): string {
  const channels = [colors.primary, colors.brand, colors.info].map(askOrbChannels);
  const config = { motion: ASK_ORB_MOTION, shader: ASK_ORB_SHADER, colors: channels, state, still, zoom: halo ? 1.38 : 1.04, glow: halo ? 1 : 0 };
  const [first] = channels.map((rgb) => `rgb(${rgb.map((v) => Math.round(v * 255)).join(',')})`);
  // The inset only shows where the shader cannot run: a plain sphere in the theme colour.
  const inset = halo ? '18%' : '0';
  return [
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}canvas{display:block;width:100%;height:100%}',
    `.flat{position:absolute;inset:${inset};width:auto;height:auto;right:${inset};bottom:${inset};border-radius:50%;background:${first}}</style>`,
    `</head><body><canvas id="o"></canvas><script>${RUNNER}(${JSON.stringify(config)});</script></body></html>`,
  ].join('');
}
