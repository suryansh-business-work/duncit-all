import type { NearbyType, StrategicPoint } from '@duncit/utils';

/** One partner on the map. `distance` is what its label says; '' when it is not known. */
export interface MapPin extends StrategicPoint {
  id: string;
  type: NearbyType;
  name: string;
  distance: string;
}

export interface MapColors {
  anchor: string;
  ring: string;
  types: Record<NearbyType, string>;
  /** The zone's readiness shade; the radius circle is filled with it when there is one. */
  area?: string;
}

export interface MapDrawing {
  centre: StrategicPoint;
  name: string;
  /** The research's radius; null draws no circle. */
  radiusKm: number | null;
  /** What the map opens on. */
  bounds: { north: number; south: number; east: number; west: number } | null;
  pins: readonly MapPin[];
  colors: MapColors;
}

/** What the page tells the app: a press on one pin or a crowded one, or that Google's map did not load. */
export type MapMessage = { type: 'press'; ids: string[] } | { type: 'failed' };

export function readMapMessage(raw: string): MapMessage | null {
  try {
    const message = JSON.parse(raw) as Partial<{ type: string; ids: unknown }> | null;
    if (message?.type === 'failed') return { type: 'failed' };
    if (message?.type !== 'press' || !Array.isArray(message.ids)) return null;
    return { type: 'press', ids: message.ids.map(String) };
  } catch {
    return null;
  }
}

/** A value as script text: no `<`, so a partner's name can never close the script it sits in. */
const asScript = (value: unknown): string =>
  JSON.stringify(value).replaceAll('<', String.raw`\u003c`);

/** Marks the chosen partner, or none. */
export const selectScript = (id: string | null): string => `choose(${asScript(id)});true;`;
/** Shows these partners, or everything when none is named. */
export const fitScript = (ids: readonly string[] = []): string => `fit(${asScript(ids)});true;`;

/**
 * The page's script. Pins nearer than GAP pixels are one numbered pin, worked
 * out again at every zoom; the chosen partner is never inside one. Every place
 * comes from the server: nothing here makes one up.
 */
const SCRIPT = `
var GAP = 34, map, info, chosen = null, drawn = [];
function tell(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
function failed() { tell({ type: 'failed' }); }
window.gm_authFailure = failed;
function at(place) { return new google.maps.LatLng(place.lat, place.lng); }
function pixel(place) {
  var point = map.getProjection().fromLatLngToPoint(at(place)), scale = Math.pow(2, map.getZoom());
  return { x: point.x * scale, y: point.y * scale };
}
function crowds() {
  var found = [];
  DATA.pins.slice().sort(function (a, b) { return (b.id === chosen) - (a.id === chosen); }).forEach(function (pin) {
    var spot = pixel(pin);
    var near = found.find(function (crowd) {
      return crowd.pins[0].id !== chosen && Math.hypot(crowd.x - spot.x, crowd.y - spot.y) < GAP;
    });
    if (near) near.pins.push(pin);
    else found.push({ x: spot.x, y: spot.y, pins: [pin] });
  });
  return found;
}
function circle(color, size) {
  return { path: google.maps.SymbolPath.CIRCLE, scale: size, fillColor: color, fillOpacity: 1, strokeColor: DATA.colors.ring, strokeWeight: 2, labelOrigin: new google.maps.Point(0, 0) };
}
function put(thing) { thing.setMap(map); drawn.push(thing); }
function paint() {
  if (!map.getProjection()) return;
  drawn.forEach(function (thing) { thing.setMap(null); });
  drawn = [];
  DATA.pins.forEach(function (pin) {
    var picked = pin.id === chosen;
    put(new google.maps.Polyline({ path: [at(DATA.centre), at(pin)], strokeColor: DATA.colors.types[pin.type], strokeOpacity: picked ? 1 : 0.35, strokeWeight: picked ? 4 : 1, clickable: false }));
  });
  crowds().forEach(function (crowd) {
    var first = crowd.pins[0], many = crowd.pins.length > 1, picked = first.id === chosen;
    var marker = new google.maps.Marker({
      position: at(first),
      title: many ? crowd.pins.map(function (pin) { return pin.name; }).join(', ') : first.name,
      icon: circle(DATA.colors.types[first.type], many || picked ? 13 : 9),
      label: many ? { text: String(crowd.pins.length), color: DATA.colors.ring, fontWeight: '700' } : undefined,
      zIndex: picked ? 3 : 2
    });
    marker.addListener('click', function () { tell({ type: 'press', ids: crowd.pins.map(function (pin) { return pin.id; }) }); });
    put(marker);
    if (picked) {
      info.setContent(document.createTextNode(first.distance ? first.name + ', ' + first.distance : first.name));
      info.open({ map: map, anchor: marker, shouldFocus: false });
    }
  });
  put(new google.maps.Marker({ position: at(DATA.centre), title: DATA.name, icon: circle(DATA.colors.anchor, 14), zIndex: 4, clickable: false }));
}
function choose(id) {
  chosen = id;
  if (!map) return;
  info.close();
  paint();
}
function fit(ids) {
  if (!map) return;
  if (ids.length === 0) {
    if (DATA.bounds) map.fitBounds(DATA.bounds, 24);
    return;
  }
  var box = new google.maps.LatLngBounds();
  DATA.pins.forEach(function (pin) { if (ids.indexOf(pin.id) >= 0) box.extend(at(pin)); });
  map.fitBounds(box, 48);
}
function draw() {
  map = new google.maps.Map(document.getElementById('canvas'), { center: DATA.centre, zoom: 13, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'cooperative' });
  info = new google.maps.InfoWindow({ disableAutoPan: true });
  if (DATA.radiusKm) new google.maps.Circle({ map: map, center: DATA.centre, radius: DATA.radiusKm * 1000, strokeColor: DATA.colors.anchor, strokeOpacity: 0.8, strokeWeight: 1, fillColor: DATA.colors.area || DATA.colors.anchor, fillOpacity: DATA.colors.area ? 0.22 : 0.06, clickable: false });
  map.addListener('idle', paint);
  fit([]);
}
`;

/** Google's map of one centre and its partners, as the page a WebView shows. */
export const mapDocument = (key: string, drawing: MapDrawing): string =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">` +
  `<style>html,body,#canvas{height:100%;margin:0}</style></head><body><div id="canvas"></div>` +
  `<script>var DATA = ${asScript(drawing)};${SCRIPT}</script>` +
  `<script async src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=draw" onerror="failed()"></script>` +
  `</body></html>`;
