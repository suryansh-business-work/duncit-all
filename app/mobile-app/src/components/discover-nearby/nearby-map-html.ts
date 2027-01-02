import { solid, type MapStyle } from './nearby-map-styles';

export interface LatLng {
  lat: number;
  lng: number;
}

/** One pin: a place, how many pods are on there, and what a screen reader says for it. */
export interface MapPin extends LatLng {
  key: string;
  count: number;
  label: string;
}

export interface NearbyMapConfig {
  apiKey: string;
  centre: LatLng;
  radiusKm: number;
  pins: MapPin[];
  styles: MapStyle[];
  /** Theme colours: the accent (pins, circle), the text on it, the ink and the page ground. */
  accent: string;
  onAccent: string;
  ink: string;
  paper: string;
  youAreHere: string;
  reduceMotion: boolean;
}

/** What the page inside the WebView tells the screen. */
export type MapMessage = { type: 'ready' } | { type: 'error' } | { type: 'place'; key: string };

/**
 * Data goes into the page as JSON inside a <script>: a pod title holding
 * "</script>" must not end it, so every "<" is written as its escape.
 */
const LT_ESCAPE = '\\u003c';
const scriptJson = (value: unknown) => JSON.stringify(value).split('<').join(LT_ESCAPE);

/**
 * The Discover map page the WebView loads: Google Maps JS with the radius
 * circle in the accent, fitted to the screen; "you are here"; one pin per
 * place as a real button (a dot with a slow pulse, the count on a shared
 * place) whose tap posts `{ type: 'place', key }`. A script or key failure
 * posts `{ type: 'error' }`. Android's bridge `postMessage` is a Java method
 * that takes exactly one string (a second argument throws), so only the web
 * twin's `window.parent` gets the target origin. Pin labels are set as attributes, never as HTML,
 * because pod titles are member-written. mWeb twin: NearbyMap + NearbyPin.
 */
export function buildNearbyMapHtml(c: NearbyMapConfig): string {
  const paper = solid(c.paper, c.paper);
  const accent = solid(c.accent, paper);
  const onAccent = solid(c.onAccent, accent);
  const ink = solid(c.ink, paper);
  const data = scriptJson({
    centre: c.centre,
    radiusKm: c.radiusKm,
    pins: c.pins,
    styles: c.styles,
    accent,
    youAreHere: c.youAreHere,
  });
  const still = c.reduceMotion ? '.pin,.ring{animation:none}.ring{opacity:0}' : '';
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>
html,body,#map{margin:0;height:100%;background:${paper}}
.pin{position:absolute;transform:translate(-50%,-50%);width:44px;height:44px;border:0;padding:0;background:transparent;display:grid;place-items:center;animation:pop .32s ease-out both}
.ring{position:absolute;width:18px;height:18px;border-radius:50%;background:${accent};opacity:.5;animation:pulse 2.4s ease-out infinite}
.dot{position:relative;box-sizing:border-box;min-width:18px;height:18px;border-radius:999px;background:${accent};color:${onAccent};border:2px solid ${paper};font:700 11px system-ui,sans-serif;display:grid;place-items:center}
.dot.many{min-width:26px;height:26px;padding:0 4px}
.you{position:absolute;transform:translate(-50%,-50%);box-sizing:border-box;width:16px;height:16px;border-radius:50%;background:${paper};border:4px solid ${ink};pointer-events:none}
@keyframes pulse{from{transform:scale(1);opacity:.55}to{transform:scale(2.6);opacity:0}}
@keyframes pop{from{opacity:0;transform:translate(-50%,-50%) scale(.2)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
${still}
</style></head><body><div id="map"></div>
<script>
var D=${data};
function send(m){var s=JSON.stringify(m),n=window.ReactNativeWebView;if(n)n.postMessage(s);else window.parent.postMessage(s,'*');}
window.gm_authFailure=function(){send({type:'error'});};
function makePin(p,i,pane){
  var b=document.createElement('button');b.className='pin';b.style.animationDelay=Math.min(i*30,900)+'ms';
  b.setAttribute('aria-label',p.label);
  var ring=document.createElement('span');ring.className='ring';ring.style.animationDelay=(i%6)*0.4+'s';
  var dot=document.createElement('span');dot.className=p.count>1?'dot many':'dot';
  if(p.count>1)dot.textContent=String(p.count);
  b.appendChild(ring);b.appendChild(dot);
  b.addEventListener('click',function(e){e.stopPropagation();send({type:'place',key:p.key});});
  var shield=google.maps.OverlayView.preventMapHitsAndGesturesFrom;if(shield)shield(b);
  pane.appendChild(b);return {el:b,p:p};
}
function init(){try{
  var g=google.maps;
  var map=new g.Map(document.getElementById('map'),{center:D.centre,zoom:13,disableDefaultUI:true,zoomControl:true,clickableIcons:false,gestureHandling:'greedy',styles:D.styles});
  var circle=new g.Circle({map:map,center:D.centre,radius:D.radiusKm*1000,strokeColor:D.accent,strokeOpacity:0.8,strokeWeight:1.5,fillColor:D.accent,fillOpacity:0.08,clickable:false});
  map.fitBounds(circle.getBounds(),24);
  function Layer(){}
  Layer.prototype=new g.OverlayView();
  Layer.prototype.onAdd=function(){
    var pane=this.getPanes().overlayMouseTarget;
    this.you=document.createElement('div');this.you.className='you';
    this.you.setAttribute('role','img');this.you.setAttribute('aria-label',D.youAreHere);
    pane.appendChild(this.you);
    this.pins=D.pins.map(function(p,i){return makePin(p,i,pane);});
  };
  Layer.prototype.draw=function(){
    var pr=this.getProjection();
    function at(el,lat,lng){var pt=pr.fromLatLngToDivPixel(new g.LatLng(lat,lng));el.style.left=pt.x+'px';el.style.top=pt.y+'px';}
    at(this.you,D.centre.lat,D.centre.lng);
    this.pins.forEach(function(x){at(x.el,x.p.lat,x.p.lng);});
  };
  Layer.prototype.onRemove=function(){};
  new Layer().setMap(map);
  send({type:'ready'});
}catch(e){send({type:'error'});}}
</script>
<script async src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(c.apiKey)}&v=weekly&callback=init" onerror="send({type:'error'})"></script>
</body></html>`;
}

/** A message from the map page, or null for anything that is not one of ours. */
export function parseMapMessage(raw: unknown): MapMessage | null {
  if (typeof raw !== 'string') return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    // Other scripts on the page (Google's own) post messages too; only ours are JSON of this shape.
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { type, key } = value as { type?: unknown; key?: unknown };
  if (type === 'ready' || type === 'error') return { type };
  if (type === 'place' && typeof key === 'string') return { type, key };
  return null;
}
