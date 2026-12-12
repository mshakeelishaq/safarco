// Everything the screens display, derived from app state. Ported from the
// design's renderVals(); the screens in components/ read from this.
import { CLOSED_NOTES } from './content';
import { P as PR, pumpPrice, PUMP_EXTRA, HIDE_SPOTS, SECURITY_AREAS, riskOf, HAVE_VEHICLE, EDGES, MODES, MON, MONTH_FULL, NODES, NODE_INFO, POPULAR, POP_DEST, SUGGEST_POOL, SUNRISE, SUNSET, TIERS, TIER_G, VEH, CAT, CAT2, GRADS, DESTS, STOP_KIND, PLACE_INFO, type VehicleId } from './engine/data';
import { FOOD } from './engine/food';
import { dismissInstall, offerInstallNow, startInstall, wasDismissed } from './install';
import { foodTipsFor } from './foodtips';
import { homeStopsFor, drivingDays, planRoadKey, shapeBetween, vehiclesFor, pickAt, roadParts, roadSig, roadsOnlyIn, routeOptions, setRoutePick, type Trip, legClosure, liveRoadKey, AIR_IN, bestAirport, closedOnRoute, flyNorth, viaIsb, DAY_OUT_H, SHORT2_H, MAX_DRIVE_H, plannedJeeps, roomPlan, circuit, sideTrips, dayTripOptions, tripFrom, airFor, babusarClosed, buildPlan, coachFare, configsFor, costFor, freeDays, jeepMatch, jeepsFor, roadFit, scheduledPlaces, seasonInfo, suggestions, trip, type PlanDay, type Suggestion, resetTripCache, winterSwitch, cityDaysOf, abroadExtraDays, flyOutOf } from './engine/engine';
import { clock, dayLabel, dur, fmt, fmtN, inM, isoAdd, isoOf, isoOff, kShort, mapsQ, mon } from './engine/format';
/** A driving day this long (hours at the wheel) makes the trip tight: the plan offers a night on the way. */
const TIGHT_H = 8;
import { LIVE, fxRate, placesKey, routeKey, type Spot } from './engine/live';
import { sunTimes } from './engine/sun';
import { checkPricesUrl, flightSearchUrl, nightRange, pkrUsd, usd } from './money';
import { routePoints, weatherPlan } from './weather/route';
import { weatherView } from './weather/view';
import { SECTIONS, activeAlerts, checkedText, isStale, prices, type Section } from './prices';
import { areaOf, nearPoint, onTrip, telLink, waLink } from './local';
import { ratingOf } from './reviews';
import { SEASONS, WISHES, highlightIn, highlightsOf, iconFor, monthsLabel, nextStartIn, seasonOf, seasonPicks, wishOf, wishPlaces } from './engine/seasons';
import { isRated, markRated, ratedKey } from './rated';
import { CITIES, CITY, CITY_DUP, DST, cityOr, placesFor, seasonFactor } from './engine/places';
import type { AppState, Patch } from './state';
import { NO_EDITS } from './state';
import { dropKey, editDay, planKey, type EditedStop } from './edits';
import { THEMES } from './state';
import { offlineStale, tilesAlong } from './offline';
import { WINTER_JEEP_DAY, winterRule } from './engine/winter';
import { BUSY_WEEKENDS, SNOW_FT, readWeek, snowAdvice, snowData, snowSeason, snowUrl } from './weather/snow';
/** Mountain road (km) beyond which signal drops for long stretches: Naran and beyond yes, Murree no. */
const REMOTE_KM = 100;
import { cardPhoto, destPhoto, ownPhoto } from './photos';
import { tripMode } from './view-trip';
import { phaseOf } from './run';
import { fuelByDay, fuelQueryPoints, type DayFuel } from './engine/fuel';
import { LANGS, setLang, t } from './i18n';

export interface Api {
  set: (p: Patch) => void;
  later: (ms: number, fn: () => void) => void;
  locate: () => void;
  setPeople: (k: 'adults' | 'kids' | 'elders', d: number) => void;
  toggleOffline: () => void;
  share: () => void;
  newTrip: () => void;
  /** On the road: record a check-in, tell family on WhatsApp. */
  checkIn?: (place: string, arrived?: boolean) => void;
  /** Draw and share the trip card picture. */
  shareCard?: () => void;
  /** Start a new trip with a wish already chosen. */
  nextTrip?: (wish: string) => void;
  /** A new destination (s.destPick): save this trip and plan a new one, switch this one, or add it as a stop. */
  changeDest?: (how: 'new' | 'switch' | 'add') => void;
}


/** Directions to a place in Google Maps: its own spot when SafarCo knows it, else a search by name and town. */
/** Big cities worth a stop on the way north or south: offered as places to add however far from the destination. */
const WAY_CITIES = ['lahore', 'islamabad', 'karachi', 'multan', 'peshawar', 'hyderabad', 'sukkur', 'bahawalpur', 'taxila'];

function directionsTo(name: string, town: string) {
  const k = Object.keys(PLACE_INFO).find(x => x.endsWith('|' + name)), p = k ? PLACE_INFO[k] : null;
  const dest = p && p.lat != null && p.lon != null ? `${p.lat},${p.lon}` : encodeURIComponent(`${name}, ${town}, Pakistan`);
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=${p?.access === 'walk' ? 'walking' : 'driving'}`;
}

export function buildView(s: AppState, api: Api) {
  const { set } = api;
  // From abroad, the trip starts at the airport that suits the destination (until the traveller picks one).
  if (s.abroad && s.airAuto) s = { ...s, origin: bestAirport(s.corridor, mon(s)) };
  // The road the traveller picked (GT Road over the M-2) holds for every trip figure below.
  setRoutePick(s);
  /** Places with a security advisory: still offered, after the others, and always marked. */
  const risky = (id: string) => !!riskOf(id);
  const M = mon(s), c0 = trip(s.corridor, s.origin, M), nights = Math.max(1, s.days - 1), sug = suggestions(s);
  // A circuit (more than one place) goes round once: its totals replace the one-place "each way" figures.
  const L = circuit(s), stopNames = L ? L.order.map(k => DST(k).name) : [];
  const c = L ? { ...c0, loop: true, to: stopNames.join(' · '), km: L.km, kmStr: fmtN(L.km), hours: L.hours, hrs: t('{n} h drive in total', { n: Math.round(L.hours) }), via: stopNames.join(' → '),
    legs: L.hops.flatMap(h => h.legs), legDays: L.legDays, minDays: L.minDays, cuts: [] as number[], flatKm: L.flatKm, mtnKm: L.mtnKm } : { ...c0, loop: false };
  /** A leg end on the map: home, a place ('@hunza' or 'DEST'), or a town on the road network. */
  const pointAt = (n: string): { lat: number; lon: number } => n === 'HOME' ? cityOr(s.origin) : n === 'DEST' ? DST(s.corridor) : n.startsWith('@') ? DST(n.slice(1)) : { lat: NODES[n][0], lon: NODES[n][1] };
  // The spending limit is optional: without one, trips are priced, not judged against a number.
  const capOn = s.capOn !== false, cap = capOn ? s.cap : Infinity;
  const cc = costFor(s), { rows, total } = cc, pct = capOn ? total / s.cap : 0, air = airFor(s.corridor, viaIsb(s) ? 'Islamabad' : s.origin), P = s.groupSize;
  const health = !capOn ? { label: t('{amount} each', { amount: kShort(total / Math.max(1, s.groupSize)) }), bg: 'var(--fill)', fg: 'var(--ink2)' } : pct < 0.85 ? { label: t('Healthy'), bg: 'rgba(46,229,157,.14)', fg: 'var(--g)' } : pct <= 1 ? { label: t('Near cap'), bg: 'rgba(255,181,71,.16)', fg: 'var(--amb)' } : { label: t('Over cap'), bg: 'rgba(255,107,91,.16)', fg: 'var(--cor)' };
  const hasHub = c.hub !== undefined;
  const isAir = s.vehicle === 'air' && !!air;

  let gate: { show: boolean; icon?: string; bg?: string; border?: string; tile?: string; title?: string; msg?: string } = { show: false };
  if (hasHub && s.vehicle !== 'suv') gate = { show: true, icon: 'ph-warning-octagon', bg: 'linear-gradient(135deg,rgba(255,107,91,.24),rgba(255,79,123,.08))', border: 'rgba(255,107,91,.45)', tile: 'linear-gradient(135deg,#FF8A6B,#FF4F7B)',
    title: s.vehicle === 'sedan' ? t('Sedan Undercarriage Risk: Final track requires 4x4.') : t('Final track requires 4x4.'), msg: t('Park at Raikot Bridge. Local jeep for the last 12 km: PKR 8,000 – 10,000.') };
  else if (hasHub) gate = { show: true, icon: 'ph-check-circle', bg: 'linear-gradient(135deg,rgba(46,229,157,.2),rgba(25,194,184,.06))', border: 'rgba(46,229,157,.4)', tile: 'linear-gradient(135deg,#2EE59D,#0FA678)', title: t('4x4 cleared for the Raikot–Tato track'), msg: t('Expect about 1.5 h at walking pace. Low range recommended.') };

  const ring = (k: string) => s.flash === k ? '0 0 0 2px #2EE59D, 0 0 40px -6px rgba(46,229,157,.7)' : '0 30px 60px -30px rgba(0,0,0,.6)';
  const ringConic = (p: number, a: string, b: string) => `conic-gradient(${a} 0%, ${b} ${p}%, rgba(255,255,255,.08) ${p}% 100%)`;
  const mb = (n: number) => n >= 10 ? Math.round(n) : n.toFixed(1);
  // Rough download size: vector + terrain tile per square along the route, ~35 kB each.
  const liveRoute = LIVE.route[liveRoadKey(s.corridor, s.origin, mon(s))];
  const routeCoords: [number, number][] = !L && liveRoute && liveRoute.status === 'ok' ? liveRoute.data.coords
    : [cityOr(s.origin), ...c.legs.map(l => pointAt(l.b))].map(p => [p.lon, p.lat] as [number, number]);
  const estMB = Math.max(5, Math.round(tilesAlong(routeCoords).length * 2 * 0.035));
  // A map saved for an earlier route: offer to save this one instead. Mountain roads lose signal; elsewhere it's optional.
  const stale = s.offline === 'ready' && offlineStale(liveRoadKey(s.corridor, s.origin, mon(s))), mtnRoad = c.mtnKm >= REMOTE_KM;
  const off = stale
    ? { ring: ringConic(0, 'var(--sky)', 'var(--vio)'), glow: 'rgba(111,211,255,.15)', icon: 'ph-cloud-arrow-down', iconC: 'var(--amb)', pct: t('~{n} MB', { n: estMB }), title: t('Your trip changed'), sub: s.offlineErr || t('The map saved on this phone is for an earlier route. Save this trip’s route instead.'), btnBg: 'var(--cta)', btnFg: 'var(--onCta)', btnBorder: '0', btnShadow: '0 18px 36px -14px rgba(46,229,157,.75)', btnIcon: 'ph-download-simple', btnLabel: t('Update offline map') }
    : s.offline === 'ready'
    ? { ring: ringConic(100, 'var(--g)', '#19C2B8'), glow: 'rgba(46,229,157,.6)', icon: 'ph-shield-check', iconC: 'var(--g)', pct: t('Ready'), title: t('Survival Mode on'), sub: t('Route map · {mb} MB saved on this phone', { mb: mb(s.offlineMB) }), btnBg: 'var(--fill)', btnFg: 'var(--ink)', btnBorder: '1px solid var(--line2)', btnShadow: 'none', btnIcon: 'ph-trash', btnLabel: t('Clear cache') }
    : s.offline === 'downloading'
      ? { ring: ringConic(s.progress, 'var(--sky)', 'var(--vio)'), glow: 'rgba(155,123,255,.55)', icon: 'ph-cloud-arrow-down', iconC: 'var(--sky)', pct: s.progress + '%', title: t('Caching for offline…'), sub: t('{mb} MB so far · route map, terrain, trip and weather', { mb: mb(s.offlineMB) }), btnBg: 'var(--fill)', btnFg: 'var(--mute)', btnBorder: '1px solid var(--line)', btnShadow: 'none', btnIcon: 'ph-hourglass', btnLabel: t('Downloading') }
      : { ring: ringConic(0, 'var(--sky)', 'var(--vio)'), glow: 'rgba(111,211,255,.15)', icon: 'ph-wifi-slash', iconC: 'var(--amb)', pct: t('~{n} MB', { n: estMB }), title: mtnRoad ? t('No signal on parts of this road') : t('Optional: save the map'), sub: s.offlineErr || (mtnRoad ? t('Mountain roads lose signal. Save the route map and your trip on this phone, so they still open.') : t('Signal is good on most of this road. Save the map and your trip in case it drops.')), btnBg: 'var(--cta)', btnFg: 'var(--onCta)', btnBorder: '0', btnShadow: '0 18px 36px -14px rgba(46,229,157,.75)', btnIcon: 'ph-download-simple', btnLabel: t('Download for offline') };

  const tierC: Record<string, string> = { Premium: 'var(--vio)', Standard: 'var(--g)', Backpacker: 'var(--amb)', Search: 'var(--sky)' };
  const tierG: Record<string, string> = { Premium: 'linear-gradient(135deg,#9B7BFF,#5B6CFF)', Standard: 'linear-gradient(135deg,#2EE59D,#0FA678)', Backpacker: 'linear-gradient(135deg,#FFB547,#FF7A3D)', Search: 'linear-gradient(135deg,#6FD3FF,#3B8DFF)' };
  const fitsS = (x: { ok: boolean; total: number }) => x.ok !== false && x.total <= cap;
  const opts = configsFor(s).map(cf => { const r = costFor({ ...s, vehicle: cf.vehicle, tier: cf.tier }); return { ...cf, total: r.total, ok: r.ok, why: r.why }; }).filter(o => !o.why && o.ok).sort((a, b) => a.total - b.total);
  const applyCfg = (o: { vehicle: VehicleId; tier: AppState['tier'] }) => () => { set({ vehicle: o.vehicle, tier: o.tier, ...(o.tier !== s.tier ? { nightRate: null, rateOwn: false } : {}), flash: 'budget' }); api.later(2200, () => set({ flash: null })); };
  const warn = { bg: 'linear-gradient(135deg,rgba(255,181,71,.22),rgba(255,122,61,.06))', border: 'rgba(255,181,71,.45)', tile: 'linear-gradient(135deg,#FFB547,#FF7A3D)', icon: 'ph-trend-down' };
  const good = { bg: 'linear-gradient(135deg,rgba(155,123,255,.22),rgba(111,211,255,.06))', border: 'rgba(155,123,255,.45)', tile: 'linear-gradient(135deg,#9B7BFF,#6FD3FF)', icon: 'ph-arrow-fat-lines-up' };
  type Tip = { show: boolean; bg?: string; border?: string; tile?: string; icon?: string; title?: string; msg?: string; cta?: string; apply?: () => void };
  let tip: Tip = { show: false };
  if (cc.why === 'No airport') tip = { show: true, ...warn, icon: 'ph-airplane-tilt', title: t('No flights to {name}', { name: c.name }), msg: t('{name} has no airport with scheduled flights. Drive, or hire a car with a driver.', { name: c.name }), cta: t('Hire car'), apply: () => set({ vehicle: 'rentcar' }) };
  else if (!cc.ok && s.vehicle === 'air') tip = { show: true, ...warn, icon: 'ph-calendar-x', title: t('{n} days is too short to fly in', { n: s.days }), msg: t('Northern flights are often delayed by weather. Plan at least 3 days.'), cta: t('Set 3 days'), apply: () => set({ days: 3 }) };
  else if (!cc.ok && L) tip = { show: true, ...warn, icon: 'ph-calendar-x', title: t('{n} days isn’t enough for this route', { n: s.days }), msg: t('{places}: {km} km round trip, about {h} h at the wheel over {d} driving days, plus time to see each place.', { places: stopNames.join(', '), km: c.kmStr, h: Math.round(c.hours), d: c.legDays }), cta: t('Set {n} days', { n: c.minDays }), apply: () => set({ days: c.minDays }) };
  else if (!cc.ok) tip = { show: true, ...warn, icon: 'ph-calendar-x', title: t('{n} days isn’t enough for this route', { n: s.days }), msg: c.legDays > 1
    ? t('{km} km by road, about {h} h each way. That’s {d} driving days each way at {max} h a day, plus 1 day there.', { km: c.kmStr, h: Math.round(c.hours), d: c.legDays, max: MAX_DRIVE_H })
    : t('{km} km by road, about {h} h each way. That’s {d} driving day each way at {max} h a day, plus 1 day there.', { km: c.kmStr, h: Math.round(c.hours), d: c.legDays, max: MAX_DRIVE_H }), cta: t('Set {n} days', { n: c.minDays }), apply: () => set({ days: c.minDays }) };
  else if (capOn && total > s.cap) {
    const fit = opts.filter(fitsS);
    if (fit.length) { const o = fit[fit.length - 1]; tip = { show: true, ...warn, title: t('{amount} over your cap', { amount: fmt(total - s.cap) }), msg: t('{name} ({vehicle}, {tier} stays) comes to {amount}.', { name: t(o.name), vehicle: t(VEH[o.vehicle].short), tier: t(TIERS[o.tier].label).toLowerCase(), amount: fmt(o.total) }), cta: t('Switch'), apply: applyCfg(o) }; }
    else {
      const minD = cc.minDays || 2, cheapest = Math.min(total, ...configsFor(s).map(cf => costFor({ ...s, vehicle: cf.vehicle, tier: cf.tier })).filter(r => r.ok && !r.why).map(r => r.total)), need = Math.ceil(cheapest / 5000) * 5000;
      tip = s.days - 1 >= minD
        ? { show: true, ...warn, title: t('{amount} over your cap', { amount: fmt(total - s.cap) }), msg: t('Even the cheapest option is over. Drop a day or raise the cap.'), cta: t('−1 day'), apply: () => set({ days: s.days - 1 }) }
        : { show: true, ...warn, title: t('{amount} over your cap', { amount: fmt(total - s.cap) }), msg: t('This route needs at least {n} days, so cutting days won’t work. The cheapest option comes to {amount}.', { n: minD, amount: fmt(cheapest) }), cta: t('Cap {amount}', { amount: kShort(need) }), apply: () => set({ cap: need }) };
    }
  } else {
    const up = opts.filter(o => fitsS(o) && o.total > total + 1000);
    if (capOn && up.length && s.cap - total > s.cap * .15) { const o = up[up.length - 1]; tip = { show: true, ...good, title: t('{amount} to spare', { amount: fmt(s.cap - total) }), msg: t('Upgrade to {name} ({vehicle}, {tier} stays) for {amount}.', { name: t(o.name), vehicle: t(VEH[o.vehicle].short), tier: t(TIERS[o.tier].label).toLowerCase(), amount: fmt(o.total) }), cta: t('Upgrade'), apply: applyCfg(o) }; }
  }

  const canNext = s.step === 0 ? (s.quick ? !!s.mood : !!s.wish) : s.step === 1 ? !!s.origin : s.step === 2 ? !!s.mode : true;
  const chip = (on: boolean) => ({ bg: on ? 'var(--cta)' : 'var(--fill)', fg: on ? 'var(--onCta)' : 'var(--ink2)', border: on ? 'transparent' : 'var(--line2)' });
  const fitCount = s.mode === 'know' ? 0 : sug.list.filter(fitsS).length;
  const obTitles = [
    { title: t('What do you want to see?'), sub: t('Pick the trip you dream of. SafarCo suggests the best months and places for it.') },
    s.abroad ? { title: t('Your flights'), sub: t('Where you land, any days in that city first, and where you fly home from. You can change these later.') }
      : { title: t('Which city do you live in?'), sub: t('Your trip starts here. Distance, fuel, tolls and travel time are calculated from it.') },
    { title: t('Where do you want to go?'), sub: s.abroad ? t('Flying in from abroad. Search any city or tourist spot, or let SafarCo suggest one.') : t('From {origin}. Search any city or tourist spot, or let SafarCo suggest one.', { origin: s.origin || 'Islamabad' }) },
    { title: t('When are you going?'), sub: t('Tentative dates are fine. Roads, season and prices change with the month.') },
    { title: t('Who’s travelling, and how?'), sub: t('Fares, meals and rooms are worked out for each person.') },
    { title: t('How do you like to stay?'), sub: t('Prices are worked out for your trip. You can set a spending limit if you have one.') },
    s.mode === 'know' ? { title: t('Your {name} options', { name: DST(s.dest).name }), sub: capOn ? t('Move the budget and the options re-rank instantly.') : t('Every way to go, with the full price for your group.') }
      : capOn ? { title: t('Trips that fit your budget'), sub: t('Ranked for your dates, days and budget.') } : { title: t('Trips for you'), sub: t('Ranked for your dates and wish, priced for your group.') }];
  // "How do you like to stay?": each kind of stay with its price for this trip, worked out live.
  const stayOpts = s.step !== 5 || s.screen === 'app' ? [] : (['backpacker', 'standard', 'premium'] as const).map(tier => {
    const cfgs = configsFor(s).filter(cf => cf.tier === tier), W2 = s.wish && s.wish !== 'any' ? wishPlaces(s.wish).map(p => p.id) : [];
    const places = s.mode === 'know' ? [s.dest] : (W2.length >= 3 ? W2 : [...new Set([...W2, ...SUGGEST_POOL])]).filter(k => DST(k).name !== s.origin);
    const rs = places.flatMap(k => cfgs.map(cf => costFor({ ...s, corridor: k, vehicle: cf.vehicle, tier, extra: s.mode === 'know' ? s.extra : [] }))).filter(r => !r.why);
    const totals = rs.filter(r => r.ok).map(r => r.total), need = rs.length ? Math.min(...rs.map(r => r.minDays)) : 0;
    const low = totals.length ? Math.min(...totals) : 0, on = s.tier === tier;
    const info = { backpacker: { label: t('Budget'), sub: t('Guest houses and dhabas'), icon: 'ph-tent' }, standard: { label: t('Standard'), sub: t('Good hotels and restaurants'), icon: 'ph-bed' }, premium: { label: t('Comfort'), sub: t('Resorts and the best views'), icon: 'ph-star' } }[tier];
    return { key: tier, ...info, on, low, tile: TIER_G[tier],
      // Too short for this kind of stay (it means going by road): one tap makes the trip long enough.
      price: !low ? (need > s.days ? t('Needs {n} days by road', { n: need }) : t('Not for this trip')) : s.mode === 'know' ? fmt(low) : t('From {amount}', { amount: fmt(low) }),
      each: low ? t('{amount} each', { amount: kShort(low / Math.max(1, s.groupSize)) }) : need > s.days ? t('Tap to make it {n} days', { n: need }) : '',
      onClick: () => set({ tier, pickId: null, nightRate: null, rateOwn: false, ...(!low && need > s.days && need <= 14 ? { days: need, daysSet: true } : {}) }) };
  });

  const geoOf = (q: string) => LIVE.geo[q.trim().toLowerCase()];
  const destRows = (() => {
    // Onboarding's destination step, and Edit trip → Change destination.
    const changing = s.sheet === 'dest' && s.screen === 'app';
    if (!changing && (s.step !== 2 || s.mode !== 'know')) return [];
    const q = s.dq.trim().toLowerCase(), o = s.origin || 'Islamabad';
    let ids: string[];
    if (!q) ids = POP_DEST.slice();
    else {
      const cur = DESTS.filter(d => [d.name, d.town || '', d.region].some(x => x.toLowerCase().includes(q))).map(d => d.id);
      const cit = CITIES.filter(c => !CITY_DUP.has(c.n) && (c.n.toLowerCase().includes(q) || c.p.toLowerCase().includes(q))).sort((a, b) => (+b.n.toLowerCase().startsWith(q) - +a.n.toLowerCase().startsWith(q)) || a.n.localeCompare(b.n)).map(c => 'city:' + c.n);
      ids = [...cur, ...cit]; const g = geoOf(q); if (g && g.status === 'ok') g.data.forEach(n => { const id = 'city:' + n; if (CITY[n] && !CITY_DUP.has(n) && !ids.includes(id)) ids.push(id); });
    }
    ids = ids.filter(id => DST(id).name !== o);
    if (!q && !changing && !ids.includes(s.dest) && DST(s.dest).name !== o) ids.unshift(s.dest);
    if (changing) ids = ids.filter(id => id !== s.corridor);
    return ids.slice(0, 30).map(id => {
      const D = DST(id), tr = trip(id, o, M), on = changing ? s.destPick === id : s.dest === id;
      const fitTxt = s.have === 'car' || s.have === 'bike' ? roadFit(HAVE_VEHICLE[s.have], id, o, M)?.text || '' : '';
      return { key: id, name: D.name, fit: fitTxt, risk: riskOf(id) ? t(riskOf(id)!.short) : '', sub: (D.ft != null && !D.generic ? t('{region} · {ft} ft', { region: D.region, ft: fmtN(D.ft) }) : D.region) + (D.checked === false ? ' · ' + t('not checked yet') : ''), meta: t('{km} km · {h} h', { km: tr.kmStr, h: Math.round(tr.hours) }) + (changing && tr.minDays > s.days ? ' · ' + t('{n}+ days', { n: tr.minDays }) : ''), icon: D.icon, onClick: changing ? () => set({ destPick: id }) : () => set({ dest: id, corridor: id, pickId: null, ...(id !== s.corridor ? { extra: [] } : {}) }),
        bg: on ? 'rgba(255,181,71,.12)' : 'transparent', border: on ? 'rgba(255,181,71,.5)' : 'transparent', iconC: on ? 'var(--amb)' : 'var(--mute)', checkOp: on ? 1 : 0 };
    });
  })();

  const oqT = s.oq.trim().toLowerCase();
  // The traveller's added and removed places and chosen departure times (see src/edits.ts).
  const pk = planKey(s), edits = s.edits.key === pk ? s.edits : { ...NO_EDITS, key: pk };
  const plan = buildPlan({ ...s, departAt: edits.times });
  /** Leave earlier or later on one day; null goes back to the suggested time. */
  const setDepart = (day: number, h: number | null) => { const times = { ...(edits.times || {}) }; if (h == null) delete times[day]; else times[day] = Math.max(3, Math.min(12, h)); set({ edits: { ...edits, times } }); };
  const edited = plan.days.map((d, i) => editDay(d, i, edits));
  const addPick = (day: number, p: { name: string; note: string; href: string }) => set({ edits: { ...edits, picks: [...edits.picks, { day, ...p }] }, toast: t('Added {name} to Day {n}', { name: p.name, n: day + 1 }) });
  const removeStop = (day: number, x: EditedStop) => x.added
    ? set({ edits: { ...edits, picks: edits.picks.filter(p => !(p.day === day && p.name === x.label)) } })
    : set({ edits: { ...edits, drops: [...edits.drops, dropKey(day, x.label)] } });

  // Weather along the whole route (see src/weather).
  const liveRoad = LIVE.route[liveRoadKey(s.corridor, s.origin, mon(s))];
  const rPoints = routePoints(s, plan, !L && liveRoad && liveRoad.status === 'ok' ? liveRoad.data.coords : null);
  const wPlan = weatherPlan(s, plan, rPoints), rw = weatherView(s, plan, rPoints, wPlan, c.mtnKm >= REMOTE_KM);

  // Fuel pumps along the road, for trips where you fill the tank yourself (see src/engine/fuel.ts).
  const ownTank = ['sedan', 'suv', 'bike', 'rentcar', 'rent4x4', 'coaster'].includes(s.vehicle) && s.screen === 'app';
  const roadLine = !L && liveRoad && liveRoad.status === 'ok' ? liveRoad.data.coords : null;
  const fuel = ownTank ? fuelByDay(plan, rPoints, roadLine) : new Map<number, DayFuel>();
  const fuelPoints = ownTank && roadLine ? fuelQueryPoints(rPoints).map(p => ({ lat: p.lat, lon: p.lon })) : [];
  const fuelPins = [...fuel.entries()].filter(([i]) => plan.days[i].kind !== 'return').flatMap(([, f]) => f.stops)
    .map(x => ({ key: x.key, lat: x.lat, lon: x.lon, text: x.count > 1 ? t('{place}: {n} fuel pumps', { place: x.place || x.name, n: x.count }) : `${x.place ? x.place + ': ' : ''}${x.name === 'Fuel station' ? t('Fuel station') : x.name}` }));

  // Places to stay and see, from OpenStreetMap via Geoapify, plus honest price ranges.
  const D = DST(s.corridor), sf = seasonFactor(D, M), AD = s.adults + s.elders;
  const rooms = s.rooms === 'shared' ? Math.ceil(s.groupSize / 4) : Math.max(1, Math.ceil(AD / 2));
  // Places from the live map that the admin (or SafarCo) marked as wrong are left out.
  const hidden = new Set([...HIDE_SPOTS, ...prices().hiddenSpots].map(x => x.trim().toLowerCase()));
  const spotsAt = (kind: 'sights' | 'hotels', lat: number, lon: number) => { const e = LIVE.places[placesKey(kind, lat, lon)]; return { loading: !e || e.status === 'loading', list: e && e.status === 'ok' ? e.data.filter(x => !hidden.has(x.name.trim().toLowerCase())) : [] as Spot[] }; };
  const check = (q: string, checkin: string, n: number) => checkPricesUrl(q, checkin, n, AD, s.kids, rooms);

  // Season guide: the best places by season, what's best in the trip's month, and this trip's season.
  const note = (id: string) => prices().seasonNotes[id] || '';
  const kmFrom = (id: string) => trip(id, s.origin, M).km;
  const goTo = (id: string, months: number[]) => {
    const keep = months.includes(mon(s)) && s.startDate >= isoAdd(1);
    const date = keep ? s.startDate : nextStartIn(months);
    if (s.screen === 'onboard') set({ guide: false, mode: 'know', dest: id, corridor: id, pickId: null, startDate: date, step: Math.max(s.step, 3) });
    else set({ guide: false, dest: id, corridor: id, chosen: id, pickId: null, startDate: date, toast: t('Planning {name} for {month}', { name: DST(id).name, month: MONTH_FULL[+date.slice(5, 7) - 1] }) });
  };
  const guide = {
    initial: seasonOf(M).id,
    seasons: SEASONS.map(se => ({ ...se, label: t(se.label), blurb: t(se.blurb), picks: seasonPicks(se.id).filter(p => DST(p.id).name !== s.origin).sort((a, b) => +risky(a.id) - +risky(b.id) || +!!a.h.caution - +!!b.h.caution || kmFrom(a.id) - kmFrom(b.id))
      .map(p => ({ key: p.id + se.id, name: p.name, region: p.region, text: t(p.h.text), ...iconFor(p.h), when: monthsLabel(p.h.months), caution: [p.h.caution ? t(p.h.caution) : '', risky(p.id) ? t(riskOf(p.id)!.short) : ''].filter(Boolean).join(' · '), note: note(p.id), km: t('{km} km', { km: fmtN(kmFrom(p.id)) }), onPick: () => goTo(p.id, p.h.months) })) })),
    open: () => set({ guide: true, sheet: 'none', settings: false }), close: () => set({ guide: false })
  };
  /** A suggestion card: the place's guide photo once loaded (else ours for the season), what's special, when, how far. */
  const pickCard = (id: string, h: { text: string; months: number[]; caution?: string }) => {
    const w = LIVE.wiki[id], img = w && w.status === 'ok' && w.data?.image;
    return { photo: ownPhoto(id, h.months.includes(M) ? M : h.months[0]) || img || cardPhoto(id, h.months.includes(M) ? M : h.months[0]), text: t(h.text), when: monthsLabel(h.months), km: s.origin ? t('{km} km', { km: fmtN(kmFrom(id)) }) : '', risk: risky(id) ? t('Security risk area') : '' };
  };
  const bestNow = { month: MONTH_FULL[M - 1], picks: DESTS.filter(d => DST(d.id).name !== s.origin).flatMap(d => { const h = highlightIn(d.id, M); return h ? [{ id: d.id, name: d.name, h }] : []; })
    .sort((a, b) => +risky(a.id) - +risky(b.id) || +!!a.h.caution - +!!b.h.caution || kmFrom(a.id) - kmFrom(b.id)).slice(0, 10)
    .map(p => ({ key: p.id, name: p.name, ...iconFor(p.h), ...pickCard(p.id, p.h), caution: !!p.h.caution, on: s.dest === p.id && s.mode === 'know', onClick: () => set({ mode: 'know', dest: p.id, corridor: p.id, pickId: null }) })) };
  const tripSeason = (() => {
    const Dd = DST(s.corridor); if (Dd.generic) return null;
    const h = highlightIn(s.corridor, M), first = highlightsOf(s.corridor)[0], Mo = MONTH_FULL[M - 1];
    const extra = note(s.corridor);
    if (h && !h.caution) { const ht = t(h.text); return { tone: 'good' as const, text: t('Great time to go: {what} ({months}).', { what: s.lang === 'ur' ? ht : ht.charAt(0).toLowerCase() + ht.slice(1), months: monthsLabel(h.months) }), note: extra, alts: [], altLabel: '' }; }
    if (h) return { tone: 'care' as const, text: t('{text} in {month}. {caution}', { text: t(h.text), month: Mo, caution: h.caution ? t(h.caution) : '' }), note: extra, alts: [], altLabel: '' };
    const off = (Dd.warn && Dd.warn[0].includes(M)) || (Dd.best && !Dd.best.includes(M));
    if (!off) return Dd.best ? { tone: 'good' as const, text: t('Good time to visit {name} (best {months}).', { name: Dd.name, months: monthsLabel(Dd.best) }), note: extra, alts: [], altLabel: '' } : null;
    const alts = DESTS.filter(d => d.id !== s.corridor && DST(d.id).name !== s.origin).flatMap(d => { const x = highlightIn(d.id, M); return x && !x.caution ? [{ id: d.id, name: d.name, text: x.text }] : []; })
      .sort((a, b) => kmFrom(a.id) - kmFrom(b.id)).slice(0, 3).map(a => ({ key: a.id, name: a.name, text: t(a.text), onClick: () => set({ dest: a.id, corridor: a.id, chosen: a.id, pickId: null }) }));
    const bestWhen = highlightsOf(s.corridor).filter(x => !x.caution).map(x => monthsLabel(x.months)).join(', ') || monthsLabel(Dd.best || []);
    return { tone: 'off' as const, text: Dd.warn && Dd.warn[0].includes(M)
      ? t('{month} isn’t a good time for {name}. {warn} Best: {when}.', { month: Mo, name: Dd.name, warn: t(Dd.warn[1]), when: bestWhen })
      : t('{month} isn’t a good time for {name}. Best: {when}.', { month: Mo, name: Dd.name, when: bestWhen }), note: extra, alts, altLabel: t('In {month}, try:', { month: Mo }) };
  })();

  // The admin's trusted hotels, drivers and road alerts, kept to the places this trip passes.
  const tripLine: [number, number][] = s.vehicle === 'air' ? [] : routeCoords;
  const tripStops = [{ lat: D.lat, lon: D.lon }, ...plan.days.flatMap(d => d.stay ? [{ lat: d.stay.lat, lon: d.stay.lon }] : [])];
  const shortDate = (iso: string) => { const d = new Date(iso + 'T00:00'); return isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const contact = (phone: string) => ({ wa: waLink(phone), tel: telLink(phone) });
  // Rating opens after the stay: a hotel from the morning after its night, a driver from the day
  // after the trip first sleeps near them (or after the trip if it only passes by).
  const today = isoAdd(0), tripEnd = isoOff(s.startDate, Math.max(0, plan.days.length - 1));
  const rateOpen = (kind: 'hotel' | 'driver', id: string, name: string, date: string) => date < today ? () => set({ sheet: 'review', reviewFor: { kind, id, name, date } }) : null;
  const driverDay = (area: string) => { const i = plan.days.findIndex(d => d.stay && nearPoint(area, d.stay.lat, d.stay.lon, 25)); return i >= 0 ? isoOff(s.startDate, i + 1) : tripEnd; };
  const drivers = prices().drivers.filter(x => x.active && onTrip([x.area], tripLine, tripStops)).map(x => ({
    key: x.id, name: x.name, area: areaOf(x.area)?.name || '', vehicle: x.seats ? t('{vehicle} · {n} seats', { vehicle: x.vehicle, n: x.seats }) : x.vehicle,
    rate: !x.rate ? '' : x.checked ? t('{rate} · checked {date}', { rate: `PKR ${fmtN(x.rate)} (${usd(x.rate)})`, date: shortDate(x.checked) }) : `PKR ${fmtN(x.rate)} (${usd(x.rate)})`, note: x.note, ...contact(x.phone),
    rating: ratingOf('driver', x.id), date: driverDay(x.area), review: rateOpen('driver', x.id, x.name, driverDay(x.area)) }));
  const trustedAt = (lat: number, lon: number) => prices().hotels.filter(h => h.active && nearPoint(h.area, lat, lon, 15));

  // After the trip: ask about each trusted hotel and driver it used, once per person.
  const tripKey = `trip:${s.corridor}|${s.startDate}`;
  const afterTrip = (() => {
    if (tripEnd >= today || isRated(tripKey)) return null;
    const seen = new Set<string>(), items: { kind: 'hotel' | 'driver'; id: string; name: string; date: string; when: string }[] = [];
    plan.days.forEach((d, i) => d.stay && trustedAt(d.stay.lat, d.stay.lon).forEach(h => {
      if (seen.has('h' + h.id)) return; seen.add('h' + h.id);
      items.push({ kind: 'hotel', id: h.id, name: h.name, date: isoOff(s.startDate, i), when: t('Night of {date}', { date: dayLabel(s.startDate, i) }) });
    }));
    drivers.forEach(x => items.push({ kind: 'driver', id: x.key, name: x.name, date: x.date, when: x.vehicle }));
    const left = items.filter(x => !isRated(ratedKey(x.kind, x.id))).map(x => ({ ...x, key: ratedKey(x.kind, x.id),
      rate: () => set({ sheet: 'review', reviewFor: { kind: x.kind, id: x.id, name: x.name, date: x.date } }),
      skip: () => { markRated(ratedKey(x.kind, x.id)); set({}); } }));
    return left.length ? { items: left, dismiss: () => { markRated(tripKey); set({}); } } : null;
  })();
  const tierRanges = (['backpacker', 'standard', 'premium'] as const).map(k => ({ key: k, label: t(TIERS[k].label), on: s.tier === k, ...nightRange(k, sf) }));
  const destHotels = spotsAt('hotels', D.lat, D.lon), destSights = spotsAt('sights', D.lat, D.lon);
  const nightsAtDest = plan.days.filter(d => d.stay && d.stay.town === D.town).length || 1;
  const stays = {
    town: D.town, month: MONTH_FULL[M - 1], ranges: tierRanges, loading: destHotels.loading && !(D.hotels || []).length,
    source: destHotels.list.length ? 'OpenStreetMap' : (D.hotels || []).length ? t('SafarCo’s picks (check they’re open)') : '',
    searchUrl: check(D.town, s.startDate, s.days - 1),
    list: (destHotels.list.length
      ? destHotels.list.slice(0, 8).map(h => ({ name: h.name, note: h.km ? t('{type} · {km} km from centre', { type: t(h.type), km: h.km }) : t(h.type), tier: h.type, lat: h.lat, lon: h.lon }))
      : (D.hotels || []).map(([name, tier, note]) => ({ name, note: t(note), tier, lat: D.lat, lon: D.lon })))
      .map(h => ({ ...h, key: h.name, checkUrl: check(`${h.name}, ${D.town}`, s.startDate, nightsAtDest), mapUrl: mapsQ(`${h.name}, ${D.town}`) }))
  };
  const planned = new Set(placesFor(D, M).map(p => p[0].toLowerCase()));
  const nearby = { loading: destSights.loading, list: destSights.list.filter(x => !planned.has(x.name.toLowerCase())).slice(0, 8).map(x => ({ key: x.name, name: x.name, note: x.km ? t('{type} · {km} km', { type: t(x.type), km: x.km }) : t(x.type), href: mapsQ(`${x.name}, ${D.town}`) })) };
  const fx = fxRate(), wikiE = LIVE.wiki[D.id];

  // Places to add to a day: the destination's places and live sights, or sights near a driving day's night stop.
  const inPlan = new Set(edited.flatMap(e => e.stops.map(x => x.label.toLowerCase())));
  // A place's own sights: its guide plus live ones (each place on a circuit has its own).
  const poolFor = (X: typeof D) => { const live = X.id === D.id ? destSights : spotsAt('sights', X.lat, X.lon);
    return { loading: live.loading, list: [...placesFor(X, M).map(p => ({ name: p[0], note: [t(p[1]), t(p[2])].filter(Boolean).join(' · '), href: p[4] || mapsQ(`${p[0]}, ${X.town}`) })),
      ...live.list.map(x => ({ name: x.name, note: x.km ? t('{type} · {km} km', { type: t(x.type), km: x.km }) : t(x.type), href: mapsQ(`${x.name}, ${X.town}`) }))] }; };
  const placeAt = (town: string) => (L ? L.order : [s.corridor]).map(k => DST(k)).find(X => X.town === town) || null;
  const suggestFor = (d: PlanDay, i: number) => {
    let title = '', pool: { name: string; note: string; href: string }[] = [], loading = false;
    const here = d.stay ? placeAt(d.stay.town) : null;
    if (d.kind === 'explore') { const p = poolFor(here || D); title = t('Also nearby · tap + to add'); pool = p.list; loading = p.loading; }
    else if (d.stay && (d.kind === 'drive' || d.kind === 'return')) {
      const st = d.stay, near = spotsAt('sights', st.lat, st.lon);
      title = t('Near {town} for the evening', { town: st.town });
      if (here) { const p = poolFor(here); pool = p.list; loading = p.loading; }
      else { pool = near.list.map(x => ({ name: x.name, note: x.km ? t('{type} · {km} km', { type: t(x.type), km: x.km }) : t(x.type), href: mapsQ(`${x.name}, ${st.town}`) })); loading = near.loading; }
    }
    const seen = new Set<string>();
    // "Hoper Glacier" and "Hoper Glacier, Nagar" are the same place.
    const same = (a: string, b: string) => a === b || a.startsWith(b + ',') || b.startsWith(a + ',') || a.startsWith(b + ' ') || b.startsWith(a + ' ');
    const taken = [...inPlan];
    const list = pool.filter(p => { const k = p.name.toLowerCase(); if (taken.some(x => same(x, k)) || [...seen].some(x => same(x, k))) return false; seen.add(k); return true; })
      .slice(0, d.kind === 'explore' ? 6 : 4).map(p => ({ key: p.name, ...p, add: () => addPick(i, p) }));
    return { title, list, loading: loading && !list.length };
  };

  // Where each price comes from and when it was last checked, for the prices this trip uses.
  const own = ['sedan', 'suv', 'bike', 'rentcar', 'rent4x4', 'coaster'].includes(s.vehicle);
  const used: Section[] = [...(own ? ['fuel', 'tolls'] as Section[] : []), 'stays', ...(['rentcar', 'rent4x4', 'coaster'].includes(s.vehicle) || isAir ? ['hire'] as Section[] : []),
    ...(s.vehicle === 'public' ? ['coach'] as Section[] : []), ...(isAir ? ['fares'] as Section[] : []), ...(rows.some(r => /jeep/i.test(r.label)) ? ['jeeps'] as Section[] : [])];
  const priceNotes = used.map(k => ({ key: k, label: t(SECTIONS[k].label), source: t(SECTIONS[k].source), checked: checkedText(k), ok: !isStale(k),
    rate: k === 'fuel' ? t('petrol {petrol}, diesel {diesel} a litre at the pump (government rate + Rs {extra})', { petrol: fmt(pumpPrice()), diesel: fmt(pumpPrice(true)), extra: PUMP_EXTRA }) : '' }));
  // Tickets: SafarCo has no bus or train timetables, so it links to the websites that sell them (checked Dec 2026).
  const tk = {
    bus: [{ key: 'bookme', icon: 'ph-bus', label: 'Bookme', sub: t('Bus tickets from Daewoo, NATCO, Faisal Movers and others, and some trains'), href: 'https://bookme.pk/' },
      { key: 'sasta-bus', icon: 'ph-bus', label: 'Sastaticket', sub: t('Bus tickets from the big bus companies'), href: 'https://www.sastaticket.pk/bus-tickets' }],
    train: [{ key: 'pakrail', icon: 'ph-path', label: 'Pakistan Railways', sub: t('Official train times, fares and e-tickets (Rabta)'), href: 'https://www.pakrail.gov.pk/' }],
    air: [{ key: 'pia', icon: 'ph-airplane-tilt', label: 'PIA', sub: t('The national airline’s own website'), href: 'https://www.piac.com.pk/' },
      { key: 'sasta-air', icon: 'ph-airplane-tilt', label: 'Sastaticket', sub: t('Compare flights from PIA, Airblue and other airlines'), href: 'https://www.sastaticket.pk/flights-booking' }],
  };
  const ticketLinks = isAir ? [...tk.air, ...tk.bus, ...tk.train] : [...tk.bus, ...tk.train, ...tk.air];
  // Jeep tracks (Deosai, Basho…): locals know them, so hire a jeep even with your own 4x4.
  const jeepTrips = s.vehicle === 'air' ? [] : plannedJeeps(s, c0, M);
  const jeepNote = jeepTrips.length ? [{ icon: 'ph-jeep', color: 'var(--amb)', text: t('{places}: hire a local jeep and driver, even with your own 4x4, unless you know these roads and have driven them before.', { places: jeepTrips.map(j => t(j[1])).join(', ') }) }] : [];
  // The trip goes to or through an area with a security advisory (the Makran coast).
  const securityOn = SECURITY_AREAS.filter(a => a.on && ([s.corridor, ...(s.extra || [])].some(k => a.dests.includes(k)) || c.legs.some(l => a.roads.includes(l.road) || a.nodes.includes(l.a) || a.nodes.includes(l.b))));
  /** Other roads worth a thought for this trip (GT Road or the M-2, the KKH or Babusar), with what each changes. */
  const roadChoice = (() => {
    if (L || isAir || s.vehicle === 'public' || s.vehicle === 'bike' || s.abroad) return null;
    const { best, options } = routeOptions(s.corridor, s.origin, M), cur = c0;
    const others = [{ avoid: [] as string[], trip: best }, ...options].filter(o => roadSig(o.trip) !== roadSig(cur));
    if (!others.length) return null;
    const veh = VEH[s.vehicle], units = vehiclesFor(s, veh);
    // Fuel and tolls there and back, as the budget works them out.
    const spend = (tr: Trip) => ((tr.flatKm / (veh.mileage || 1) + tr.mtnKm / (veh.mtn || 1)) * pumpPrice(veh.diesel) + tr.tolls.reduce((a, x) => a + x[1], 0) * (veh.tollX || 1)) * units * 2;
    const name = (a: Trip, b: Trip) => { const r = roadsOnlyIn(a, b); return { roads: r.roads, label: (r.roads.slice(0, 2).join(' + ') || a.via) + (r.via ? ' ' + t('via {town}', { town: r.via }) : '') }; };
    const note = (roads: string[], tr: Trip) => {
      const r = roads[0] || '';
      if (tr.legs.some(l => l.road === r && l.mtn)) return t('Mountain road: slower, so check the weather and landslides before you go.');
      if (roadParts(r).some(x => /^M-\d|Motorway|Expressway/.test(x))) return t('Motorway: fewer stops, clean service areas, safer at night. Tolls.');
      return t('Through towns: more food and fuel choices, but busier, with trucks. No tolls.');
    };
    const mins = (h: number) => dur(Math.round(Math.abs(h) * 12) / 12), mine = name(cur, others[0].trip);
    return {
      fastest: roadSig(cur) === roadSig(best),
      current: { label: mine.label, detail: `${cur.kmStr} km · ${t('about {time}', { time: mins(cur.hours) })}`, note: note(mine.roads, cur) },
      options: others.map(o => {
        const n = name(o.trip, cur), dKm = o.trip.km - cur.km, dH = o.trip.hours - cur.hours, dRs = Math.round((spend(o.trip) - spend(cur)) / 100) * 100, dDays = o.trip.legDays - cur.legDays;
        const bits = [
          dKm <= -5 ? t('{n} km shorter', { n: fmtN(-dKm) }) : dKm >= 5 ? t('{n} km longer', { n: fmtN(dKm) }) : t('about the same distance'),
          Math.abs(dH) < 0.1 ? t('about the same time') : dH > 0 ? t('about {time} slower', { time: mins(dH) }) : t('about {time} quicker', { time: mins(dH) }),
          Math.abs(dRs) < 500 ? '' : dRs < 0 ? t('saves about {amount} on fuel and tolls, both ways', { amount: fmt(-dRs) }) : t('about {amount} more on fuel and tolls, both ways', { amount: fmt(dRs) }),
          dDays > 0 ? (dDays === 1 ? t('1 more driving day each way') : t('{n} more driving days each way', { n: dDays })) : dDays < 0 ? (dDays === -1 ? t('1 driving day less each way') : t('{n} driving days less each way', { n: -dDays })) : ''
        ].filter(Boolean);
        return { key: o.avoid.join(',') || 'fastest', fastest: !o.avoid.length, label: n.label, detail: bits.join(' · '), note: note(n.roads, o.trip),
          apply: () => set({ roadPick: o.avoid.length ? { at: pickAt(s), avoid: o.avoid } : null }) };
      })
    };
  })();
  // Roads the admin marked closed that this trip would normally take.
  const closedNotes = (L ? [] : closedOnRoute(s.corridor, s.origin, M)).map(r => ({ icon: 'ph-road-horizon', color: 'var(--cor)', text: [c.legs.some(l => legClosure(l) === r) ? t('{road} is closed now, and there is no other way: check before you go.', { road: r }) : t('{road} is closed now. SafarCo plans the way round it.', { road: r }), CLOSED_NOTES[r] ? t(CLOSED_NOTES[r]) : ''].filter(Boolean).join(' ') }));
  const alertNotes = activeAlerts().filter(a => !a.areas?.length || onTrip(a.areas, tripLine, tripStops)).map(a => ({ icon: 'ph-megaphone', color: 'var(--cor)', text: a.date ? t('{alert} (posted {date})', { alert: `${a.title}${a.message ? `: ${a.message}` : ''}`, date: dayLabel(a.date, 0) }) : `${a.title}${a.message ? `: ${a.message}` : ''}` }));

  // "What do you want to see?": the first question, then a check that the dates and place fit the wish.
  const W = wishOf(s.wish), lowerEn = (x: string) => s.lang === 'ur' ? x : x.charAt(0).toLowerCase() + x.slice(1);
  // What's in season now comes first, then what comes next through the year.
  const nowM = new Date().getMonth() + 1, monthsTo = (ms: number[]) => Math.min(...ms.map(m => (m - nowM + 12) % 12));
  const wishOpts = [...WISHES.slice().sort((a, b) => monthsTo(a.months) - monthsTo(b.months)).map(w => ({ key: w.id, now: w.months.includes(nowM), icon: w.icon, grad: w.grad, label: t(w.label), tagline: t(w.tagline), when: t('Best: {months}', { months: monthsLabel(w.months) }),
      places: wishPlaces(w.id).slice(0, 4).map(p => p.name).join(' · '), on: s.wish === w.id,
      onClick: () => set({ wish: w.id, pickId: null, startDate: w.months.includes(M) && s.startDate >= isoAdd(3) ? s.startDate : nextStartIn(w.months) }) })),
    { key: 'any', now: false, icon: 'ph-compass', grad: 'linear-gradient(160deg,#9AA5B1,#5F6B78)', label: t('Show me everything'), tagline: t('Not sure yet? See what’s best for your dates.'), when: '', places: '', on: s.wish === 'any', onClick: () => set({ wish: 'any', pickId: null }) }];
  // "Plan it for me" starts with how the traveller feels, not with a kind of scenery.
  const seasonW = WISHES.find(w => w.months.includes(nowM)) || WISHES[0], beach = WISHES.find(w => w.id === 'beach');
  const MOODS = [
    { key: 'dayout', icon: 'ph-sun-horizon', grad: 'linear-gradient(160deg,#FFD27A,#F29A2E)', label: t('A day out'), tagline: t('Leave in the morning, home by night.'), wish: 'any' as const, days: 1, tier: 'standard' as const },
    { key: 'food', icon: 'ph-bowl-food', grad: 'linear-gradient(160deg,#FF8A6B,#E0453A)', label: t('A food trip'), tagline: t('Drive to a town famous for its food, and eat well.'), wish: 'any' as const, days: 1, tier: 'standard' as const },
    { key: 'drive', icon: 'ph-steering-wheel', grad: 'linear-gradient(160deg,#6FD3FF,#2F7FD8)', label: t('Just a long drive'), tagline: t('A beautiful road, music on, and back.'), wish: 'any' as const, days: 1, tier: 'standard' as const },
    { key: 'escape', icon: 'ph-coffee', grad: 'linear-gradient(160deg,#FFB547,#E07A2E)', label: t('A quick escape'), tagline: t('Two or three days away from the city’s noise.'), wish: 'any' as const, days: 3, tier: 'standard' as const },
    { key: 'relax', icon: 'ph-plant', grad: 'linear-gradient(160deg,#5ED3A6,#1E9C77)', label: t('Slow down and breathe'), tagline: t('Easy drives, good hotels, no rushing.'), wish: 'any' as const, days: 5, tier: 'premium' as const },
    { key: 'family', icon: 'ph-users-three', grad: 'linear-gradient(160deg,#F59AC0,#D9468A)', label: t('Family time'), tagline: t('Easy for kids and elders, no hard hikes.'), wish: 'any' as const, days: 5, tier: 'standard' as const },
    { key: 'north', icon: 'ph-mountains', grad: 'linear-gradient(160deg,#7FA7FF,#3B5BDB)', label: t('The big northern adventure'), tagline: t('Hunza, Skardu, the mountains you dream of.'), wish: 'any' as const, days: 8, tier: 'standard' as const },
    { key: 'season', icon: seasonW.icon, grad: seasonW.grad, label: t('Chase the season: {wish}', { wish: lowerEn(t(seasonW.label)) }), tagline: t(seasonW.tagline), wish: seasonW.id, days: 5, tier: 'standard' as const },
    ...(beach && beach.id !== seasonW.id ? [{ key: 'sea', icon: beach.icon, grad: beach.grad, label: t('Sea and sunsets'), tagline: t('Warm coast, quiet beaches.'), wish: beach.id, days: 5, tier: 'standard' as const }] : [])
  ];
  const moodOpts = MOODS.map(m => ({ key: m.key, now: false, icon: m.icon, grad: m.grad, label: m.label, tagline: m.tagline, when: m.days === 1 ? t('1 day') : t('{n} days', { n: m.days }), places: '', on: s.mood === m.key,
    onClick: () => { const w = WISHES.find(x => x.id === m.wish); set({ mood: m.key, wish: m.wish, tier: m.tier, comfort: m.key === 'relax', pickId: null, ...(s.daysSet ? {} : { days: m.days }), ...(w ? { startDate: w.months.includes(M) && s.startDate >= isoAdd(3) ? s.startDate : nextStartIn(w.months) } : {}) }); } }));
  /** The plan "Plan it for me" builds: for each place that suits the mood, its best way to go; then the best place. */
  const quickPick = () => {
    const m = s.mood, fitsCap = (total: number) => !s.capOn || total <= s.cap;
    // From abroad, each place is timed from the airport that suits it.
    const from = (k: string) => s.abroad && s.airAuto ? bestAirport(k, M) : s.origin, notHome = (k: string) => s.abroad || DST(k).name !== s.origin;
    // Short trips: a day out, a food town, or a scenic road, close enough to come home the same night (a drive may take two days).
    if (m === 'dayout' || m === 'food' || m === 'drive') {
      const CITY_PAGES = new Set(['lahore', 'islamabad', 'karachi', 'peshawar', 'multan', 'hyderabad', 'sukkur', 'bahawalpur', 'abbottabad', 'muzaffarabad', 'mingora', 'gilgit']);
      const FOOD_TOWNS = ['city:Gujranwala', 'peshawar', 'hyderabad', 'lahore', 'city:Faisalabad', 'city:Sialkot', 'city:Rawalpindi', 'multan'];
      const DRIVES = ['chakwal', 'nathia', 'murree', 'kundmalir', 'thandiani', 'shogran', 'khewra'];
      // A relaxed day out is up to about 2½ h each way; a food town at least an hour away (not the next-door city).
      const far = m === 'drive' ? SHORT2_H : m === 'dayout' ? 2.6 : DAY_OUT_H, hrs = (k: string) => trip(k, from(k), M).hours;
      const ids = (m === 'food' ? FOOD_TOWNS : m === 'drive' ? DRIVES : DESTS.map(d => d.id))
        .filter(k => notHome(k) && DST(k).hub === undefined && !(DST(k).warn && DST(k).warn![0].includes(M)) && hrs(k) <= far && (m !== 'food' || hrs(k) >= 1));
      // A drive: the longest good road that's still a day out, else a two-day one; a food trip: the nearest food town;
      // a day out: places (not cities) SafarCo has checked first, then the nearest; a city only if nothing else is near.
      const day1 = (k: string) => +(hrs(k) <= DAY_OUT_H), city = (k: string) => +CITY_PAGES.has(k), known = (k: string) => +(DST(k).checked !== false);
      const order = ids.slice().sort((a, b) => m === 'drive' ? (day1(b) - day1(a)) || hrs(b) - hrs(a) : m === 'food' ? hrs(a) - hrs(b) : (city(a) - city(b)) || (known(b) - known(a)) || hrs(a) - hrs(b));
      let first: (ReturnType<typeof suggestions>['list'][number] & { days: number }) | null = null;
      for (const k of order) {
        const days = (hrs(k) <= DAY_OUT_H ? 1 : 2) + (s.abroad ? 1 : 0), st = { ...s, mode: 'know' as const, dest: k, corridor: k, days, capOn: false, pickId: null, extra: [] };
        const ok = suggestions(st).list.filter(x => x.ok && x.vehicle !== 'air').sort((a, b) => a.total - b.total)[0];
        // With a budget, the first place that fits it; if none does, the first place at all.
        if (ok && fitsCap(ok.total)) return { ...ok, days };
        if (ok && !first) first = { ...ok, days };
      }
      return first;
    }
    const near = m === 'escape' || m === 'relax' || m === 'family', inM_ = (k: string) => { const b = DST(k).best; return !b || b.includes(M); };
    // An escape, a slow trip or family time: any month without a warning (Murree in November is lovely), no jeep-and-hike places, no ruins.
    const easy = (k: string) => { const D = DST(k); return !(D.warn && D.warn[0].includes(M)) && D.hub === undefined && k !== 'mohenjo'; };
    // Scenic places for a feeling (no city breaks), in SafarCo's order of favourites; a season's or the sea's own places for those.
    const ids = (m === 'season' || m === 'sea' ? wishPlaces(s.wish as Parameters<typeof wishPlaces>[0]).map(p => p.id) : SUGGEST_POOL)
      .filter(k => notHome(k) && (m !== 'north' || /Gilgit/.test(DST(k).region)) && (near ? easy(k) : inM_(k)));
    const opts = ids.flatMap(k => { const l = suggestions({ ...s, mode: 'know', dest: k, corridor: k, capOn: false, pickId: null, extra: [] }).list.filter(x => x.ok);
      const road = l.filter(x => flyNorth(s, k) ? x.vehicle === 'air' : x.vehicle !== 'air'), roomy = (x: typeof l[number]) => s.days - x.minDays >= 1;
      // Within the traveller's budget when one is set: the best way to go that fits, else the cheapest.
      const inCap = (x: typeof l[number]) => fitsCap(x.total), sets = [road.filter(roomy), l.filter(roomy), road, l];
      const best = [...sets.map(x => x.filter(inCap)), ...sets].find(x => x.length)?.slice().sort((a, b) => a.total - b.total)[0];
      return best ? [{ ...best, roomy: roomy(best), fits: inCap(best), known: DST(k).checked !== false, hours: trip(k, from(k), M).hours }] : []; });
    // Near and easy first for an escape, a slow trip or family time; otherwise SafarCo's favourites, then the best value.
    const fav = (k: string) => { const i = ids.indexOf(k); return i < 0 ? 99 : i; };
    return opts.sort((a, b) => +risky(a.corridor) - +risky(b.corridor) || +b.fits - +a.fits || +b.known - +a.known || +b.roomy - +a.roomy || (near ? a.hours - b.hours : fav(a.corridor) - fav(b.corridor)) || a.total - b.total)[0] || null;
  };
  const wishPicks = W ? { label: t('Best for {wish}', { wish: lowerEn(t(W.label)) }), picks: wishPlaces(W.id).filter(p => (s.abroad || DST(p.id).name !== s.origin)).slice(0, 10)
    .map(p => ({ key: p.id, name: p.name, icon: W.icon, color: W.color, ...pickCard(p.id, p.h), caution: !!p.h.caution, on: s.dest === p.id && s.mode === 'know', onClick: () => set({ mode: 'know', dest: p.id, corridor: p.id, pickId: null }) })) } : null;
  const wishNote = (() => {
    if (!W) return null;
    const placeOk = wishPlaces(W.id).some(p => p.id === s.corridor), when = W.months.includes(M);
    const alts = placeOk ? [] : wishPlaces(W.id).filter(p => !p.h.caution && DST(p.id).name !== s.origin).sort((a, b) => kmFrom(a.id) - kmFrom(b.id)).slice(0, 3)
      .map(p => ({ key: p.id, name: p.name, onClick: () => set({ dest: p.id, corridor: p.id, pickId: null, ...(s.screen === 'app' ? { chosen: p.id } : { mode: 'know' as const }) }) }));
    const nm = nextStartIn(W.months), nmLabel = MONTH_FULL[+nm.slice(5, 7) - 1];
    return {
      good: when && placeOk, icon: W.icon, color: W.color,
      text: when ? t('Your wish: {wish}. {month} is a great time for it.', { wish: t(W.label), month: MONTH_FULL[M - 1] })
        : t('Your wish: {wish}. {month} is {season}, so you may not see it. Best months: {months}.', { wish: t(W.label), month: MONTH_FULL[M - 1], season: t(seasonOf(M).label).toLowerCase(), months: monthsLabel(W.months) }),
      fix: when ? null : { label: t('Move to {month}', { month: nmLabel }), apply: () => set({ startDate: nm, pickId: null }) },
      place: placeOk || (s.screen === 'onboard' && s.mode !== 'know') ? '' : t('{name} isn’t known for {wish}. Try:', { name: DST(s.corridor).name, wish: lowerEn(t(W.label)) }), alts
    };
  })();

  // Suggestions for a wish that none of its places fit: say why, and offer the one change that fixes it.
  const wishFit = (() => {
    if (!W || s.mode !== 'suggest') return null;
    const ids = new Set(wishPlaces(W.id).map(p => p.id)), wl = sug.list.filter(x => ids.has(x.corridor));
    if (!wl.length || wl.some(fitsS)) return null;
    const q = wl.slice().sort((a, b) => (+!a.ok - +!b.ok) || a.minDays - b.minDays || a.total - b.total)[0], name = DST(q.corridor).name;
    if (!q.ok) return { text: t('From {origin}, places for {wish} are far. {name} needs at least {n} days ({how}).', { origin: s.origin || '', wish: lowerEn(t(W.label)), name, n: q.minDays, how: t(VEH[q.vehicle].short) }), cta: t('Set {n} days', { n: q.minDays }), apply: () => set({ days: q.minDays, pickId: null }) };
    const need = Math.ceil(q.total / 5000) * 5000;
    return { text: t('{name} fits your days, but comes to {amount}, more than your budget.', { name, amount: fmt(q.total) }), cta: t('Budget {amount}', { amount: kShort(need) }), apply: () => set({ cap: need, pickId: null }) };
  })();

  // Places on this trip: the main one plus up to 3 more nearby (a circuit), in SafarCo's order.
  const tripPlaces = (() => {
    const chosen = [s.corridor, ...(s.extra || [])], from = DST(s.corridor), wished = new Set(W ? wishPlaces(W.id).map(p => p.id) : []);
    const options = (s.extra || []).length >= 3 || s.vehicle === 'air' || from.generic ? [] : DESTS.filter(d => !chosen.includes(d.id) && d.name !== s.origin)
      .map(d => {
        const km = tripFrom(d.id, { n: '@' + s.corridor, lat: from.lat, lon: from.lon }, M).km;
        // On the way: a place the road from home passes close to (e.g. Lahore on the way from Karachi to Hunza), however far from the destination.
        const direct = s.origin ? trip(s.corridor, s.origin, M).km : 0, detour = !s.origin || !WAY_CITIES.includes(d.id) ? 1e9 : trip(d.id, s.origin, M).km + km - direct;
        return { d, km, detour, way: km > 450 && km < direct && detour <= Math.max(150, direct * 0.2) };
      }).filter(x => x.km <= 450 || x.way)
      .sort((a, b) => (+wished.has(b.d.id) - +wished.has(a.d.id)) || a.km - b.km);
    // Nearby places first, then up to 3 big cities on the way (Lahore on the way from Karachi to Hunza).
    const near = options.filter(x => !x.way).slice(0, 8 - Math.min(3, options.filter(x => x.way).length)), way = options.filter(x => x.way).sort((a, b) => WAY_CITIES.indexOf(a.d.id) - WAY_CITIES.indexOf(b.d.id)).slice(0, 3);
    const shown = [...near, ...way]
      .map(x => ({ key: x.d.id, name: x.d.name, sub: x.way ? t('On the way from {place}', { place: s.origin || '' }) : t('{km} km from {place}', { km: fmtN(x.km), place: from.name }), wish: wished.has(x.d.id), onClick: () => {
        // Fits in the days? Added straight away. Otherwise ask: more days, or add it anyway.
        const c2 = circuit({ ...s, extra: [...(s.extra || []), x.d.id] });
        if (!c2 || c2.minDays <= s.days || s.screen !== 'app') set({ extra: [...(s.extra || []), x.d.id].slice(0, 3), pickId: null });
        else set({ askAdd: x.d.id });
      } }));
    return {
      list: (L ? L.order : [s.corridor]).map(k => ({ key: k, name: DST(k).name, main: k === s.corridor, remove: k === s.corridor ? null : () => set({ extra: (s.extra || []).filter(x => x !== k), pickId: null }) })),
      options: shown, note: L ? t('SafarCo’s order: {order}, then home. Needs at least {n} days.', { order: stopNames.join(' → '), n: L.minDays }) : '',
      air: s.vehicle === 'air'
    };
  })();

  // "How will you travel?": what the traveller already has.
  const travelOpts = ([['any', 'ph-sparkle', t('Suggest the best way'), t('Coach, hired car or flight')], ['car', 'ph-car-profile', t('Our own car'), t('Sedan or hatchback')],
    ['suv', 'ph-jeep', t('Own SUV / 4x4'), t('Prado, Fortuner, Land Cruiser')], ['bike', 'ph-motorcycle', t('Motorbike'), t('Our own bike')]] as const).map(([k, icon, label, sub]) => {
    const on = s.have === k;
    return { key: k, icon, label, sub, on, onClick: () => set({ have: k, pickId: null, ...(k === 'any' ? {} : { vehicle: HAVE_VEHICLE[k] }) }) };
  });

  // "Getting your plan ready": the live data a new plan waits for, each ticked off as it arrives.
  const buildSteps = (() => {
    const out: { key: string; done: boolean; label: string }[] = [];
    if (!isAir) out.push({ key: 'road', done: !liveRoad || liveRoad.status !== 'loading', label: liveRoad && liveRoad.status === 'ok' ? t('Roads checked · {km} km', { km: fmtN(liveRoad.data.km) }) : liveRoad && liveRoad.status === 'loading' ? t('Checking the roads…') : t('Route planned from SafarCo’s road table') });
    const pass = rw.passes[0];
    out.push({ key: 'wx', done: !rw.destLoading, label: !rw.destLoading ? t('Weather checked for your dates') : pass ? t('Checking the weather at {place}…', { place: pass.name }) : t('Checking the weather in {place}…', { place: D.town }) });
    const waiting = plan.days.find(d => d.stay && spotsAt('hotels', d.stay.lat, d.stay.lon).loading);
    out.push({ key: 'hotels', done: !waiting, label: waiting ? t('Finding hotels in {town}…', { town: waiting.stay!.town }) : t('Hotels found for every night') });
    if (ownTank) { const busy = (liveRoad?.status === 'loading') || [...fuel.values()].some(f => f.loading); out.push({ key: 'fuel', done: !busy, label: busy ? t('Finding fuel pumps on the road…') : t('Fuel stops marked') }); }
    return out;
  })();
  const buildTips = [
    tripSeason && tripSeason.tone === 'good' ? tripSeason.text : '',
    ...rw.passes.slice(0, 2).map(p => t('{pass} is at {ft}. Carry a warm jacket, even in summer.', { pass: p.name, ft: p.ft })),
    t('Mountain roads are slower than map apps show. SafarCo plans for it.'),
    t('Tap any day in your plan to add or remove places.'),
    ...(ownTank ? [t('Fuel pumps are far apart in the mountains. SafarCo marks where to fill up.')] : [])
  ].filter(Boolean);

  // Budget: one bar split by what the money goes on, in a fixed colour order (checked for colour-blind readers).
  const BUD: [string, string][] = [['Stay', 'Stay'], ['Fuel', 'Fuel'], ['Meals', 'Meals'], ['Transport', 'Transport'], ['Tolls', 'Tolls'], ['Jeeps', 'Local jeeps']];
  const SER = s.theme === 'dark' ? ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#9085e9'] : ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#6250d6'];
  const groupOf = (label: string) => label === 'Stay' || label === 'Fuel' || label === 'Meals' || label === 'Tolls' ? label : /jeep/i.test(label) ? 'Jeeps' : 'Transport';
  const budget = (() => {
    const sums = new Map<string, number>(); rows.forEach(r => sums.set(groupOf(r.label), (sums.get(groupOf(r.label)) || 0) + r.val));
    const segs = BUD.map(([k, label], i) => ({ key: k, label: t(label), val: sums.get(k) || 0, color: SER[i] })).filter(x => x.val > 0)
      .map(x => ({ ...x, pct: total ? x.val / total * 100 : 0, amount: fmt(x.val), share: total ? `${Math.max(1, Math.round(x.val / total * 100))}%` : '' }));
    const others = opts.filter(o => !(o.vehicle === s.vehicle && o.tier === s.tier)).map(o => ({ key: o.id, name: t(o.name), sub: t('{vehicle} · {tier} stays', { vehicle: t(VEH[o.vehicle].short), tier: t(TIERS[o.tier].label) }),
      amount: fmt(o.total), diff: o.total < total ? t('Save {amount}', { amount: kShort(total - o.total) }) : t('+{amount}', { amount: kShort(o.total - total) }), cheaper: o.total < total, fits: !s.capOn || o.total <= s.cap, onClick: applyCfg(o) }));
    return { segs, others };
  })();

  const dayCount = plan.days.length;
  const dayPage = s.dayOpen != null && s.dayOpen < dayCount ? { i: s.dayOpen, close: () => set({ dayOpen: null }), prev: s.dayOpen > 0 ? () => set({ dayOpen: s.dayOpen! - 1 }) : null, next: s.dayOpen < dayCount - 1 ? () => set({ dayOpen: s.dayOpen! + 1 }) : null } : null;
  const editCount = edits.picks.length + edits.drops.length;

  const view = {
    wishOpts: s.quick ? moodOpts : wishOpts, wishPicks, wishNote, wishFit, tripPlaces, travelOpts, buildSteps, photo: destPhoto(s.corridor, M, s.startDate), cardPhoto: cardPhoto(s.corridor, M, s.startDate),
    cardStops: (() => {
      // The trip as a line of stops for the share card: home, the nights on the way, the place (and home again on a circuit).
      const home = s.origin || '', dests = [s.corridor, ...(s.extra || [])].map(k => DST(k)), nameOf = (tw: string) => dests.find(x => x.town === tw)?.name || tw;
      if (isAir) return [home, D.name];
      const towns: string[] = [];
      plan.days.forEach(d => { const n = d.stay ? nameOf(d.stay.town) : ''; if (n && n !== home && n !== towns[towns.length - 1]) towns.push(n); });
      let list = c.loop ? [home, ...towns, home] : (() => { const i = towns.indexOf(D.name); return [home, ...(i >= 0 ? towns.slice(0, i) : []), D.name]; })();
      list = list.filter((x, i) => x && x !== list[i - 1]);
      if (list.length > 5) list = [0, 1, 2, 3, 4].map(k => list[Math.round(k * (list.length - 1) / 4)]);
      return list;
    })(), buildTips, budget, dayPage, totalShort: kShort(total), openDay: (i: number) => set({ dayOpen: i }), vehIcon: VEH[s.vehicle].icon,
    editNote: editCount ? { text: editCount > 1 ? t('{n} changes to the places', { n: editCount }) : t('1 change to the places'), undo: () => set({ edits: NO_EDITS }) } : null,
    s, c, gate, tip, health, off, isAir, fuelPoints, fuelPins, drivers, afterTrip, guide, bestNow, tripSeason, wPlan, rPoints, selCorridor: sug.sel?.corridor, stays, nearby, priceNotes, ticketLinks, ratesNote: isAir ? t('Flight fares are tentative: tap a flight day to see live fares. Confirm with the airline before you book.')
      : t('Prices: {checked}. Confirm with the operator before you book.', { checked: checkedText(s.vehicle === 'public' ? 'coach' : 'hire') }),
    fxNote: fx.live ? (fx.updated ? t('US$ at 1 USD = PKR {rate} ({updated})', { rate: fx.pkrPerUsd.toFixed(2), updated: fx.updated }) : t('US$ at 1 USD = PKR {rate}', { rate: fx.pkrPerUsd.toFixed(2) })) : t('US$ at about PKR {rate} (live rate unavailable)', { rate: fx.pkrPerUsd }),
    wiki: { loading: !wikiE || wikiE.status === 'loading', info: wikiE && wikiE.status === 'ok' ? wikiE.data : null },
    stepLabel: s.quick ? `${s.step + 1} / 2` : `${s.step + 1} / 7`,
    stepBars: (s.quick ? [0, 1] : [0, 1, 2, 3, 4, 5, 6]).map(i => ({ bg: i <= s.step ? 'var(--bar)' : 'var(--line2)', glow: i <= s.step ? 'var(--barGlow)' : 'none' })),
    ob: s.quick && s.step === 0 ? { title: t('What does your heart want right now?'), sub: t('Pick a feeling. SafarCo finds the place, the way to go and the days.') } : s.quick && s.step === 1 ? { title: t('Your days, budget and city'), sub: t('SafarCo picks the best place and way to go for your wish and budget, and makes the plan. You can change anything after.') } : obTitles[s.step],
    cityCount: CITIES.length,
    // Flying in: the arrival airport, picked for the destination or by the traveller.
    abroad: s.abroad ? {
      chips: [{ key: 'auto', label: t('Best for my trip'), on: s.airAuto, onClick: () => set({ airAuto: true, pickId: null }) },
        ...AIR_IN.map(n => ({ key: n, label: n, on: !s.airAuto && s.origin === n, onClick: () => set({ airAuto: false, origin: n, pickId: null }) }))],
      note: s.airAuto ? (s.step > 1 || s.chosen ? t('{city} suits this trip best. Pick another if your flight lands elsewhere.', { city: s.origin || '' }) : t('Once you choose a place, SafarCo picks the airport closest to it.')) : t('Your trip starts in {city}.', { city: s.origin || '' }),
      home: () => set({ abroad: false, airAuto: false, origin: null, loc: 'idle', locNote: '', pickId: null })
    } : null,
    goAbroad: () => set({ abroad: true, airAuto: true, origin: bestAirport(s.corridor, M), pickId: null, oq: '' }),
    listLabel: s.oq ? (geoOf(s.oq)?.status === 'loading' ? t('Matching places · searching all of Pakistan…') : t('Matching places')) : t('Popular cities'),
    cityRows: (() => {
      const q = oqT;
      let list = q ? CITIES.filter(c => c.n.toLowerCase().includes(q) || c.p.toLowerCase().includes(q)).sort((a, b) => (+b.n.toLowerCase().startsWith(q) - +a.n.toLowerCase().startsWith(q)) || a.n.localeCompare(b.n)).slice(0, 40) : POPULAR.map(n => CITY[n]);
      if (q) { const g = geoOf(q); if (g && g.status === 'ok') g.data.forEach(n => { if (CITY[n] && !list.includes(CITY[n])) list.push(CITY[n]); }); }
      if (s.origin && !q && !POPULAR.includes(s.origin) && CITY[s.origin]) list = [CITY[s.origin], ...list];
      return list.map(c => {
        const on = s.origin === c.n;
        return { key: c.n, name: c.n, prov: c.p, onClick: () => set({ origin: c.n, pickId: null, abroad: false, airAuto: false, loc: s.loc === 'done' ? 'idle' : s.loc }),
          bg: on ? 'rgba(46,229,157,.12)' : 'transparent', border: on ? 'rgba(46,229,157,.45)' : 'transparent', pinC: on ? 'var(--g)' : 'var(--mute)', checkOp: on ? 1 : 0 };
      });
    })(),
    noCity: !!oqT && geoOf(oqT)?.status !== 'loading' && !((geoOf(oqT) as { data?: string[] } | undefined)?.data || []).length && !CITIES.some(c => c.n.toLowerCase().includes(oqT) || c.p.toLowerCase().includes(oqT)),
    locBtn: s.loc === 'done' && s.origin ? { title: `${s.origin}, ${cityOr(s.origin).p}`, sub: s.locNote, icon: 'ph-navigation-arrow', tile: 'linear-gradient(135deg,#2EE59D,#0FA678)', border: 'rgba(46,229,157,.45)' }
      : s.loc === 'locating' ? { title: t('Finding your location…'), sub: t('Waiting for GPS'), icon: 'ph-crosshair', tile: 'linear-gradient(135deg,#6FD3FF,#3B8DFF)', border: 'rgba(111,211,255,.45)' }
        : s.loc === 'denied' ? { title: t('Location is off'), sub: t('Tap to try again, or search below'), icon: 'ph-gps-slash', tile: 'linear-gradient(135deg,#FF8A6B,#FF4F7B)', border: 'rgba(255,107,91,.4)' }
          : s.loc === 'failed' ? { title: t('Couldn’t find your location'), sub: s.locNote || t('Tap to try again, or search below'), icon: 'ph-gps-slash', tile: 'linear-gradient(135deg,#FF8A6B,#FF4F7B)', border: 'rgba(255,107,91,.4)' }
            : { title: t('Use my current location'), sub: t('Finds your city automatically'), icon: 'ph-crosshair', tile: 'linear-gradient(135deg,#6FD3FF,#3B8DFF)', border: 'var(--line2)' },
    modeOpts: MODES.map((o, i) => {
      const on = s.mode === o.id, g = GRADS[i === 0 ? 2 : 3];
      return { ...o, label: t(o.label), sub: t(o.sub), onClick: () => set({ mode: o.id, pickId: null, ...(o.id === 'know' ? { corridor: s.dest } : {}) }),
        tile: `linear-gradient(135deg,${g[0]},${g[1]})`, glow: g[0],
        bg: on ? `linear-gradient(var(--fill),var(--fill)) padding-box, linear-gradient(135deg,${g[0]},${g[1]}) border-box` : 'linear-gradient(rgba(255,255,255,.05),rgba(255,255,255,.05)) padding-box, linear-gradient(rgba(255,255,255,.1),rgba(255,255,255,.1)) border-box',
        transform: on ? 'translateZ(22px) rotateX(5deg)' : 'translateZ(0)', shadow: on ? `0 22px 40px -18px ${g[0]}` : 'none',
        ringC: on ? g[0] : 'var(--line2)', dotBg: on ? g[0] : 'transparent', checkOp: on ? 1 : 0 };
    }),
    destListLabel: s.dq ? (geoOf(s.dq)?.status === 'loading' ? t('Matching places · searching all of Pakistan…') : t('Matching places')) : t('Popular destinations'),
    destRows, noDest: !!s.dq.trim() && !destRows.length && geoOf(s.dq)?.status !== 'loading',
    todayIso: isoAdd(0),
    dateRange: s.days === 1 ? dayLabel(s.startDate, 0) : `${dayLabel(s.startDate, 0)} → ${dayLabel(s.startDate, s.days - 1)}`,
    monthChips: (() => {
      const now = new Date(), sd = new Date(s.startDate + 'T00:00');
      return Array.from({ length: 12 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() + i, 1), on = sd.getMonth() === d.getMonth() && sd.getFullYear() === d.getFullYear();
        return { key: i, label: MON[d.getMonth()], sub: i === 0 || d.getMonth() === 0 ? String(d.getFullYear()) : '', onClick: () => set({ startDate: i === 0 ? isoAdd(3) : isoOf(new Date(d.getFullYear(), d.getMonth(), 15)), pickId: null }),
          bg: on ? 'linear-gradient(135deg,#FFB547,#FF7A3D)' : 'var(--fill)', fg: on ? '#2A1500' : 'var(--ink)', border: on ? 'transparent' : 'var(--line2)' };
      });
    })(),
    whenNotes: s.mode === 'know' ? seasonInfo(s, s.dest) : (() => {
      const inS = SUGGEST_POOL.filter(k => (DST(k).best || []).includes(M)).map(k => DST(k).name);
      return [{ icon: 'ph-sun', color: 'var(--g)', text: !inS.length ? t('Few destinations are in season in {month}.', { month: MONTH_FULL[M - 1] })
          : inS.length > 6 ? t('In season in {month}: {places} and more.', { month: MONTH_FULL[M - 1], places: inS.slice(0, 6).join(', ') })
          : t('In season in {month}: {places}.', { month: MONTH_FULL[M - 1], places: inS.join(', ') }) },
        ...(babusarClosed(M) ? [{ icon: 'ph-road-horizon', color: 'var(--cor)', text: t('Babusar Pass is closed in {month}. Northern routes go via Besham on the KKH.', { month: MONTH_FULL[M - 1] }) }] : []),
        (() => { const o = cityOr(s.origin), st = sunTimes(o.lat, o.lon, s.startDate); return { icon: 'ph-sun-horizon', color: 'var(--vio)', text: t('Sunrise {rise}, sunset {set} in {place} on {date}.', { rise: clock(st.rise), set: clock(st.set), place: o.n, date: dayLabel(s.startDate, 0) }) }; })()];
    })(),
    mapRouteLabel: (() => {
      const r = LIVE.route[liveRoadKey(s.corridor, s.origin, mon(s))];
      return isAir ? t('Flight path') : r && r.status === 'ok' ? t('Road from OpenRouteService · {km} km', { km: fmtN(r.data.km) }) : r && r.status === 'loading' ? t('Loading road from OpenRouteService…') : t('Route from SafarCo road table');
    })(),
    wx: rw,
    liveRoadNotes: (() => {
      if (s.screen !== 'app' || isAir) return [];
      const o = cityOr(s.origin), r = LIVE.route[liveRoadKey(s.corridor, s.origin, mon(s))];
      if (!r) return [];
      if (r.status === 'loading') return [{ icon: 'ph-globe-hemisphere-east', color: 'var(--mute)', text: t('Checking the road with OpenRouteService…') }];
      if (r.status === 'error') return [{ icon: 'ph-wifi-slash', color: 'var(--mute)', text: t('Live road check unavailable. Using SafarCo’s road table.') }];
      const lv = c.live;
      if (lv && !lv.ignored) return [{ icon: 'ph-check-circle', color: 'var(--g)', text: t('Distance checked with OpenRouteService: {km} km. Drive times use mountain and town speeds, so they are longer than map apps show.', { km: fmtN(r.data.km) }) }];
      return [{ icon: 'ph-warning', color: 'var(--cor)', text: t('OpenRouteService’s fastest road is {km} km; this plan is {planKm} km. It may use a road closed in {month}. Check before you leave.', { km: fmtN(r.data.km), planKm: c.kmStr, month: MON[M - 1] }) }];
    })(),
    roadChoice,
    /** Edit trip → Change destination: the place picked and what can happen to this plan. */
    destChange: s.sheet === 'dest' ? (() => {
      const pick = s.destPick && s.destPick !== s.corridor ? s.destPick : null, cur = DST(s.corridor).name, during = phaseOf(s.startDate, s.days, isoAdd(0)) === 'during';
      const need = pick ? trip(pick, s.origin, M).minDays : 0, extra = s.extra || [];
      return { cur, pick: pick ? DST(pick).name : '', during, saved: !!s.savedId, canAdd: !!pick && extra.length < 3 && !extra.includes(pick),
        need: pick && need > s.days ? t('{place} needs at least {n} days from {from}. The plan will offer to make it longer.', { place: DST(pick).name, n: need, from: s.origin || '' }) : '',
        back: () => set({ destPick: null }), close: () => set({ sheet: 'none', destPick: null, dq: '' }), open: () => set({ sheet: 'dest', destPick: null, dq: '' }) };
    })() : null,
    openDestChange: () => set({ settings: false, sheet: 'dest', destPick: null, dq: '' }),
    seasonNotes: [...alertNotes, ...closedNotes, ...(s.vehicle === 'bike' && !isAir ? [{ icon: 'ph-motorcycle', color: 'var(--g)', text: t('Motorbikes aren’t allowed on motorways, so this plan takes the GT Road and other highways.') }] : []), ...securityOn.map(a => ({ icon: 'ph-shield-warning', color: 'var(--cor)', text: t(a.text) })), ...seasonInfo(s, s.corridor), ...jeepNote],
    dayHint: (() => {
      const o = s.origin || 'Islamabad', okS = { tile: 'linear-gradient(135deg,#2EE59D,#0FA678)', bg: 'rgba(46,229,157,.1)', border: 'rgba(46,229,157,.3)' }, badS = { tile: 'linear-gradient(135deg,#FF8A6B,#FF4F7B)', bg: 'rgba(255,107,91,.12)', border: 'rgba(255,107,91,.4)' };
      if (s.mode === 'know' && L) {
        const bad = s.days < L.minDays;
        return { text: t('{places}: {km} km round trip, about {h} h of driving.', { places: stopNames.join(' → '), km: fmtN(L.km), h: Math.round(L.hours) }) + ' ' + (bad ? t('You need at least {n} days.', { n: L.minDays }) : t('Plan: {n} driving days in all.', { n: L.legDays })), icon: bad ? 'ph-calendar-x' : 'ph-path', ...(bad ? badS : okS) };
      }
      if (s.mode === 'know') {
        const tr = trip(s.dest, o, M), bad = s.days < tr.minDays;
        return { text: t('{from} → {to}: {km} km by road, about {h} h each way.', { from: o, to: DST(s.dest).name, km: tr.kmStr, h: Math.round(tr.hours) }) + ' ' + (bad ? t('You need at least {n} days.', { n: tr.minDays }) : tr.legDays > 1 ? t('Plan: {n} driving days each way.', { n: tr.legDays }) : t('Plan: {n} driving day each way.', { n: tr.legDays })), icon: bad ? 'ph-calendar-x' : 'ph-path', ...(bad ? badS : okS) };
      }
      const pool = SUGGEST_POOL.filter(k => DST(k).name !== o), ok = pool.filter(k => s.days >= trip(k, o, M).minDays).length;
      return { text: t('{ok} of {total} popular destinations are reachable from {from} in {days} days, driving up to {max} h a day.', { ok, total: pool.length, from: o, days: s.days, max: MAX_DRIVE_H }), icon: 'ph-path', ...(ok ? okS : badS) };
    })(),
    nightsLabel: s.days === 1 ? t('day · home the same night') : nights > 1 ? t('days · {n} nights', { n: nights }) : t('days · {n} night', { n: nights }),
    decDays: () => set({ days: Math.max(1, s.days - 1), daysSet: true }), incDays: () => set({ days: Math.min(14, s.days + 1), daysSet: true }),
    // "Plan it for me": the whole trip's budget, or no limit.
    quickBudget: [{ key: 0, label: t('No limit'), onClick: () => set({ capOn: false, pickId: null }), ...chip(!s.capOn) },
      ...[30000, 60000, 100000, 200000].map(v => ({ key: v, label: kShort(v), onClick: () => set({ capOn: true, cap: v, pickId: null }), ...chip(!!s.capOn && s.cap === v) }))],
    dayPresets: [1, 2, 3, 5, 7].map(d => ({ key: d, label: d === 1 ? t('1 day') : t('{n} days', { n: d }), onClick: () => set({ days: d, daysSet: true }), ...chip(s.days === d) })),
    capBig: fmtN(s.cap), capUsd: `≈ ${usd(s.cap)}`, capPer: t('{amount} ({usd}) per person · {days} days', { amount: fmt(s.cap / s.groupSize), usd: usd(s.cap / s.groupSize), days: s.days }),
    tripMeta: s.groupSize > 1 ? t('{n} travellers · {days} days', { n: s.groupSize, days: s.days }) : t('{n} traveller · {days} days', { n: s.groupSize, days: s.days }),
    sliderPct: (s.cap - 20000) / 480000 * 100,
    capPresets: [50000, 100000, 200000, 350000].map(v => ({ key: v, label: `${v / 1000}k`, onClick: () => set({ cap: v, pickId: null }), ...chip(s.cap === v) })),
    // Guides imported from research and not yet checked by SafarCo say so.
    // Fewer hotel changes: shown when it would change this trip (or is on).
    comfort: s.vehicle !== 'air' && (s.extra || []).length && (s.comfort || JSON.stringify(sideTrips({ ...s, comfort: true })) !== JSON.stringify(sideTrips({ ...s, comfort: false }))) ? {
      on: s.comfort, toggle: () => set({ comfort: !s.comfort, dayOpen: null, toast: s.comfort ? t('Moving on to each place again.') : t('Fewer hotel changes: nearby places are day trips now.') }),
      sub: (() => { const st = sideTrips({ ...s, comfort: true }), bases = Object.keys(st).filter(b => st[b].length); return bases.length ? t('Stay in {base} and see {list} on day trips. More driving back and forth, fewer check-ins.', { base: bases.map(b => DST(b).name).join(', '), list: bases.flatMap(b => st[b]).map(k => DST(k).name).join(', ') }) : ''; })()
    } : null,
    draftGuide: [s.corridor, ...(s.extra || [])].some(k => DST(k).checked === false) ? [t('New guide from research, not checked by SafarCo yet. Check opening times and roads locally.'), ...[s.corridor, ...(s.extra || [])].map(k => DST(k).guideNote).filter((x): x is string => !!x).map(x => t(x))].join(' ') : '',
    stayOpts, capOn,
    capToggle: capOn ? { label: t('Remove the limit'), onClick: () => set({ capOn: false, pickId: null }) }
      : { label: t('I have a spending limit'), onClick: () => set({ capOn: true, pickId: null, cap: Math.max(40000, Math.ceil((stayOpts.find(o => o.on)?.low || total) * 1.1 / 5000) * 5000) }) },
    budgetHint: !capOn ? '' : s.mode === 'know'
      ? (sug.list.find(x => x.best) ? t('Best fit for {dest}: {name}, {amount}.', { dest: DST(s.dest).label, name: t(sug.list.find(x => x.best)!.name), amount: fmt(sug.list.find(x => x.best)!.total) }) : sug.list.length ? t('{dest} starts at {amount} for this group.', { dest: DST(s.dest).label, amount: fmt(sug.list[sug.list.length - 1].total) }) : '')
      : (fitCount ? t('{n} of {total} destinations fit this budget.', { n: fitCount, total: sug.list.length }) : t('Nothing fits yet. Raise the budget or shorten the trip.')),
    sugg: sug.list.map((g: Suggestion) => {
      const on = g.key === sug.sel?.key, fits = fitsS(g);
      return { key: g.key, title: s.mode === 'know' ? t(g.name) : DST(g.corridor).label, sub: s.mode === 'know' ? t('{vehicle} · {tier} stays', { vehicle: t(VEH[g.vehicle].short), tier: t(TIERS[g.tier].label) })
          : g.name === TIERS[g.tier].label ? t('{name} · {vehicle}', { name: t(g.name), vehicle: t(VEH[g.vehicle].short) })
          : t('{name} · {vehicle} · {tier} stays', { name: t(g.name), vehicle: t(VEH[g.vehicle].short), tier: t(TIERS[g.tier].label) }),
        icon: VEH[g.vehicle].icon, tile: TIER_G[g.tier], fit: roadFit(g.vehicle, g.corridor, s.origin, M)?.text || '', amount: fmt(g.total), amountUsd: usd(g.total), best: !!g.best,
        fitLabel: !g.ok ? (g.why ? t(g.why) : t('Tap: make it {n} days', { n: g.minDays })) : fits ? (capOn ? t('{amount} left', { amount: kShort(s.cap - g.total) }) : t('{amount} each', { amount: kShort(g.total / Math.max(1, s.groupSize)) })) : `+${kShort(g.total - s.cap)}`, fitFg: fits ? 'var(--g)' : 'var(--cor)', fitBg: fits ? 'rgba(46,229,157,.14)' : 'rgba(255,107,91,.16)',
        bg: on ? 'linear-gradient(var(--fill),var(--fill)) padding-box, linear-gradient(135deg,#2EE59D,#FFB547) border-box' : 'linear-gradient(rgba(255,255,255,.05),rgba(255,255,255,.05)) padding-box, linear-gradient(rgba(255,255,255,.1),rgba(255,255,255,.1)) border-box',
        transform: on ? 'translateZ(18px) rotateX(4deg)' : 'translateZ(0)', shadow: on ? '0 22px 40px -18px rgba(46,229,157,.7)' : 'none', op: fits || on ? 1 : .62,
        onClick: () => set({ pickId: g.key, corridor: g.corridor, ...(!g.ok && !g.why && g.minDays <= 14 ? { days: g.minDays, daysSet: true } : {}) }) };
    }),
    canBack: s.step > 0, nextOp: canNext ? 1 : .45,
    back: () => set({ step: s.step - 1 }),
    next: () => {
      if (!canNext) return;
      // "Plan it for me": after the city and days, the best match for the wish becomes the plan.
      if (s.quick && s.step === 1) {
        // Places SafarCo has checked, at least two days there, by road when it fits; then by the mood.
        const q = quickPick();
        if (!q) { set({ toast: t('Nothing close enough for that from {city}. Try another feeling, or more days.', { city: s.origin || '' }) }); return; }
        if (q) set({ ...('days' in q && typeof q.days === 'number' && !s.daysSet ? { days: q.days } : {}), screen: 'app', tab: 'home', mode: 'know', quick: false, chosen: q.corridor, corridor: q.corridor, dest: q.corridor, vehicle: q.vehicle, tier: q.tier, extra: [], building: Date.now(), dayOpen: null });
        return;
      }
      if (s.step < 6) set({ step: s.step + 1, pickId: null });
      else { const g = sug.sel; if (g) set({ screen: 'app', tab: 'home', chosen: g.corridor, corridor: g.corridor, dest: g.corridor, vehicle: g.vehicle, tier: g.tier, building: Date.now(), dayOpen: null, ...(s.mode === 'know' ? {} : { extra: [] }) }); }
    },
    nextLabel: s.quick && s.step === 1 ? t('Make my plan') : s.step < 6 ? t('Continue') : t('Build this trip'),
    restart: () => api.newTrip(),
    budgetShadow: ring('budget'),     capPct: Math.round(pct * 100), totalNum: fmtN(total), totalUsd: usd(total), perPersonStr: `${fmt(total / s.groupSize)} (${usd(total / s.groupSize)})`, capStr: fmt(s.cap), barPct: Math.min(pct, 1) * 100,
    plan: (() => {
      const p = plan, K: Record<string, [string, string]> = { drive: ['linear-gradient(135deg,#2EE59D,#0FA678)', t('Drive')], explore: ['linear-gradient(135deg,#9B7BFF,#5B6CFF)', t('Explore')], return: ['linear-gradient(135deg,#FFB547,#FF7A3D)', t('Return')], fly: ['linear-gradient(135deg,#6FD3FF,#3B8DFF)', t('Fly')], transfer: ['linear-gradient(135deg,#6FD3FF,#3B8DFF)', t('Transfer')], arrive: ['linear-gradient(135deg,#6FD3FF,#3B8DFF)', t('Arrive')] };
      const depChips = [null, 4.5, 5.5, 6.5, 7.5, 8.5].map(v => { const on = (s.depart ?? null) === v; return { key: String(v), label: v === null ? t('Auto · each day') : clock(v), onClick: () => set({ depart: v }), ...chip(on) }; });
      return { summary: p.total === 1 ? t('A day out · home the same night') : t('{n} days · {m} nights', { n: p.total, m: p.total - 1 }), via: (s.abroad ? (flyOutOf(s) !== s.origin ? t('Fly into {city}, home from {out}', { city: s.origin || '', out: flyOutOf(s) || '' }) : t('Fly into {city}', { city: s.origin || '' })) + ' · ' : '') + (p.air ? t('Flights {from} ⇄ {to} · car and driver at the destination', { from: p.air.dep, to: p.air.arr }) : L ? t('{km} km round trip · {via}', { km: c.kmStr, via: c.via }) : c.hours < 0.5 ? t('Explore the city') : t('{km} km each way by road · {via}', { km: c.kmStr, via: c.via })),
        hasDep: !p.air && p.hasDrive, depChips, wxDepart: rw.depart && s.depart !== rw.depart.dep ? { ...rw.depart, label: clock(rw.depart.dep), apply: () => set({ depart: rw.depart!.dep }) } : null, depNoteC: p.late ? 'var(--amb)' : 'var(--mute)',
        depNote: p.late ? t('Some driving days end after sunset (about {time}).', { time: clock(p.sunset) }) + ' ' + (p.dep > p.rec ? t('Leave by {time}.', { time: clock(p.rec) }) : t('Consider an extra night stop.'))
          : s.depart == null ? t('Each driving day has its own suggested time, so it ends before sunset. Open a day to change it.')
          : t('Every driving day ends before sunset (the earliest is about {sunset}).', { sunset: clock(p.sunset) }),
        days: p.days.map((d, i) => ({ ...d, flight: d.kind === 'fly' && p.air && d.iso ? (() => { const out = i === p.days.findIndex(x => x.kind === 'fly'), from = out ? p.air!.dep : p.air!.arr, to = out ? p.air!.arr : p.air!.dep;
          return { from, to, fare: t('Tentative: about {fare} one way per adult', { fare: pkrUsd(p.air!.fare) }), href: flightSearchUrl(from, to, d.iso!, s.adults + s.elders, s.kids) }; })() : null, fuel: (() => { const f = fuel.get(i); if (!f || !(f.stops.length || f.notes.length || f.gaps.length || f.loading)) return null;
          return { ...f, stops: f.stops.map(x => ({ ...x, label: x.place || (x.name === 'Fuel station' ? t('Fuel station') : x.name), km: t('km {km}', { km: x.at }) })) }; })(), strip: rw.strips.get(i) || null, destWx: d.track ? null : rw.destDays.find(x => x.idx === i) || null, stay: d.stay && (() => {
          // Hotels for this night's town (live from OpenStreetMap), each linked to Booking.com for this exact night.
          const st = d.stay!, nr = nightRange(s.tier, s.rateOwn ? 1 : sf, s.nightRate), night = isoOff(s.startDate, i), live = spotsAt('hotels', st.lat, st.lon);
          const picks = live.list.length ? live.list.slice(0, 4).map(h => ({ name: h.name, note: h.km ? t('{type} · {km} km from centre', { type: t(h.type), km: Math.round(h.km * 10) / 10 }) : t(h.type) }))
            : st.curated ? [{ name: st.name, note: st.note }] : [];
          const mine = trustedAt(st.lat, st.lon).map(h => ({ name: h.name, key: 't:' + h.id, trusted: true, note: [(() => { let x = t(TIERS[h.tier].label); if (h.price) x = t('{tier} · Updated rate PKR {price} a night', { tier: x, price: fmtN(h.price) }); if (h.checked) x = t('{text} (checked {date})', { text: x, date: shortDate(h.checked) }); return x; })(), h.note].filter(Boolean).join(' · '),
            checkUrl: check(`${h.name}, ${st.town}`, night, 1), mapUrl: mapsQ(`${h.name}, ${st.town}`), ...contact(h.phone),
            rating: ratingOf('hotel', h.id), id: h.id, review: rateOpen('hotel', h.id, h.name, night) }));
          const options = [...mine, ...picks.filter(h => !mine.some(m => m.name.toLowerCase() === h.name.toLowerCase())).slice(0, Math.max(2, 4 - mine.length))
            .map(h => ({ ...h, key: h.name, trusted: false, wa: '', tel: '', rating: null, review: null, checkUrl: check(`${h.name}, ${st.town}`, night, 1), mapUrl: mapsQ(`${h.name}, ${st.town}`) }))];
          return { ...st, range: t('Suggested rate: {tier} · {range} ({usd}) a night', { tier: t(TIERS[s.tier].label), range: nr.text, usd: nr.usd }), href: check(st.town, night, 1), options, loading: live.loading && !picks.length, source: live.list.length ? 'OpenStreetMap, via Geoapify' : '' };
        })(), stops: edited[i].stops.map(x => ({ ...x, icon: STOP_KIND[x.kind][0], color: STOP_KIND[x.kind][1], remove: x.removable ? () => removeStop(i, x) : null,
          // Places and viewpoints: directions in Google Maps (the Google Maps app on a phone).
          ...(!x.href && (x.kind === 'pin' || x.kind === 'view') ? { href: directionsTo(x.label, d.dest ? DST(d.dest).town : (d.stay?.town || D.town)), nav: true } : {}) })),
          places: edited[i].places, savedMin: edited[i].saved, suggest: suggestFor(d, i),
          // What to eat here: the guide's dishes, then places travellers suggested (approved by the admin).
          food: d.dest ? (() => { const F = DST(d.dest!); return { title: t('What to eat in {place}', { place: F.name }),
            items: (FOOD[d.dest!] || (F.eat ? [[F.eat, '', ''] as const] : [])).map(([dish, where, note]) => ({ key: dish, dish: t(dish), where: where ? t(where) : '', note: note ? t(note) : '' })),
            tips: foodTipsFor(d.dest!).map(x => ({ key: String(x.id), name: x.name, dish: x.dish, note: x.note, stars: x.rating || 0, author: x.author.split(' ')[0] || t('Traveller'), href: mapsQ(`${x.name}, ${F.town}`) })),
            suggest: () => set({ sheet: 'food', foodFor: { dest: d.dest!, name: F.name } }) }; })() : null,
          // When to leave this day: the suggested time, or the traveller's own, in 15-minute steps.
          departCtl: d.depart ? (() => { const dp = d.depart!, arrive = d.track ? d.track.dep + d.track.marks[d.track.marks.length - 1][1] : null;
            return { time: clock(dp.at), suggested: t('Suggested {time}', { time: clock(dp.rec) }), own: dp.own, earlier: () => setDepart(i, dp.at - 0.25), later: () => setDepart(i, dp.at + 0.25), reset: dp.own ? () => setDepart(i, null) : null,
              warn: arrive != null && d.track && arrive > d.track.sunset ? t('You arrive after sunset with this time. Leave by {time}.', { time: clock(dp.rec) }) : '' }; })() : null,
          // A night in a town on the road (+1 day), offered on long drives; or the one chosen, to drive through again.
          roadOffer: d.kind === 'explore' && !d.timing && d.dest ? (() => {
            // A free day: a day trip to a place nearby, back to the same hotel at night.
            const opts = dayTripOptions(d.dest!, M, [s.corridor, ...(s.extra || [])]);
            return opts.length ? { icon: 'ph-car-profile', text: t('Free day. Take a day trip, back here for the night:'), chips: opts.map(o => ({ label: t('{place} · {time}', { place: o.name, time: dur(o.hours) }),
              apply: () => set({ extra: [...(s.extra || []), o.id].slice(-3), dayTrips: [...s.dayTrips, o.id], dayOpen: null, toast: t('A day trip to {place} is in the plan.', { place: o.name }) }) })) } : null;
          })() : d.side && !d.side.sleeping && s.dayTrips.includes(d.side.id) ? { icon: 'ph-car-profile', text: t('Day trip you added.'), chips: [{ label: t('Remove day trip'),
            apply: () => set({ extra: (s.extra || []).filter(k => k !== d.side!.id), dayTrips: s.dayTrips.filter(k => k !== d.side!.id), dayOpen: null, toast: t('Day trip removed. That day is free again.') }) }] }
          : d.roadNight ? (() => {
            const rn = d.roadNight!, key = (n: string) => `${rn.dir}:${n}`;
            if (rn.next) {
              // Sleep somewhere else tonight: the nights after it are worked out again from there.
              const others = s.breaks.filter(b => !b.startsWith(rn.dir + ':')), now = drivingDays(s), endTown = rn.dir === 'out' ? DST(s.corridor).town : cityOr(s.origin).n;
              const night = (node: string, long = false) => { const breaks = [...others, ...(rn.keep || []).map(key), ...(node ? [key(node)] : []), ...(long && rn.from ? [key('thru:' + rn.from)] : [])]; return { breaks, days: Math.min(14, Math.max(2, s.days + drivingDays({ ...s, breaks }) - now)) }; };
              const more = (dd: number, long: boolean, dark = false) => { const d = dd === 1 ? t('+1 day') : dd > 1 ? t('+{n} days', { n: dd }) : dd === -1 ? t('−1 day') : dd < -1 ? t('−{n} days', { n: -dd }) : ''; const x = [d, long ? t('long day') : '', dark ? t('in after dark') : ''].filter(Boolean).join(', '); return x ? ` (${x})` : ''; };
              const chips = rn.next.map(x => {
                const p = night(x.node, x.long), town = x.node ? x.town : endTown;
                return { label: t('{place} · {time}', { place: town, time: dur(x.h) }) + more(p.days - s.days, x.long, x.dark), apply: () => set({ ...p, dayOpen: null,
                  toast: x.long ? (x.dark ? t('A long day to {place}: about {time} at the wheel, in after dark. Leave at 4:30 am, and take care on mountain roads at night.', { place: town, time: dur(x.h) }) : t('A long day to {place}: about {time} at the wheel. Leave early, about 4:30 am.', { place: town, time: dur(x.h) })) : x.node ? t('A night in {place} is in the plan. The days after it follow on from there.', { place: town }) : t('Straight on to {place}.', { place: town }) }) };
              });
              if ((rn.chosen || rn.thru) && !rn.next.some(x => !x.node && !x.long)) { const p = night(''); chips.push({ label: t('Let SafarCo choose') + more(p.days - s.days, false), apply: () => set({ ...p, dayOpen: null, toast: t('SafarCo picks the nights on the road from here.') }) }); }
              const tonight = rn.tonight ? NODE_INFO[rn.tonight]?.[0] || rn.tonight : endTown;
              return chips.length ? { text: rn.tonight ? t('Tonight in {place}. Or end today’s drive in:', { place: tonight }) : t('Today’s drive ends in {place}. Or stop for the night in:', { place: tonight }), chips } : null;
            }
            if (rn.chosen) return { text: t('Night in {place}, your stop on the road.', { place: d.stay?.town || rn.chosen }), chips: [{ label: t('Drive through (−1 day)'), apply: () => set({ breaks: s.breaks.filter(b => b !== key(rn.chosen!)), days: Math.max(2, s.days - 1), dayOpen: null, toast: t('No night on the road here.') }) }] };
            if (!rn.options.length) return null;
            return { text: t('Long drive? Break it with a night in (+1 day):'), chips: rn.options.map(o => ({ label: o.town, apply: () => set({ breaks: [...s.breaks, key(o.node)], days: Math.min(14, s.days + 1), dayOpen: null, toast: t('A night in {place} is in the plan.', { place: o.town }) }) })) };
          })() : null,
          // A night at a nearby place instead of its long day trip (+1 day), or back to the day trip.
          stayOffer: d.side ? (d.side.sleeping
            ? { text: t('Night in {place}.', { place: DST(d.side.id).name }), cta: t('Make it a day trip from {place}', { place: DST(d.side.base).name }), apply: () => set({ sleepAt: s.sleepAt.filter(k => k !== d.side!.id), dayOpen: null, toast: t('{place} is a day trip from {base} again.', { place: DST(d.side!.id).name, base: DST(d.side!.base).name }) }) }
            : { text: t('A day trip from {base}, back for the night. Or stay in {place}.', { base: DST(d.side.base).name, place: DST(d.side.id).name }), cta: t('Stay a night in {place}', { place: DST(d.side.id).name }), apply: () => set({ sleepAt: [...s.sleepAt, d.side!.id], dayOpen: null, toast: t('A night in {place} is in the plan.', { place: DST(d.side!.id).name }) }) })
          : d.offer && !s.overnight ? { text: t('Stay a night in {place} and see more', { place: DST(d.offer).name }), cta: t('Add a night (+1 day)'), apply: () => set({ overnight: d.offer!, days: Math.min(14, s.days + 1), dayOpen: null, toast: t('A night in {place} is in the plan.', { place: DST(d.offer!).name }) }) }
            : s.overnight && d.stay && DST(s.overnight).town === d.stay.town ? { text: t('Night in {place}.', { place: DST(s.overnight).name }), cta: t('Make it a day trip (−1 day)'), apply: () => set({ overnight: null, days: Math.max(2, s.days - 1), dayOpen: null }) } : null,
          ...(d.kind === 'explore' ? { note: d.tip || '', meta: edited[i].places > 1 ? t('{n} places · local car or jeep', { n: edited[i].places }) : edited[i].places ? t('{n} place · local car or jeep', { n: 1 }) : t('Nothing scheduled') } : {}),
          busy: edited[i].warn ? edited[i].warn : d.kind === 'explore' && edited[i].places > 4 ? t('Busy day: {n} places. Consider moving one to another day.', { n: edited[i].places }) : '',
          tile: K[d.kind][0], kindLabel: K[d.kind][1], lineOp: i === p.days.length - 1 ? 0 : 1 })) };
    })(),
    rows: rows.map(r => ({ ...r, label: t(r.label), ...(r.label === 'Flight to Pakistan' ? { amount: t('Not included'), amountUsd: '' } : { amount: fmtN(r.val), amountUsd: usd(r.val) }), color: CAT[r.label] || 'var(--sky)', grad: `linear-gradient(135deg,${CAT[r.label] || 'var(--sky)'},${CAT2[r.label] || '#3B8DFF'})` })),
    vehChips: (Object.entries(VEH) as [VehicleId, typeof VEH[VehicleId]][]).map(([k, v]) => {
      const on = s.vehicle === k, off = k === 'air' && !air;
      return { key: k, icon: v.icon, label: t(v.short), full: t(v.label), onClick: () => { if (!off) set({ vehicle: k }); }, op: off ? .35 : 1,
        bg: on ? 'linear-gradient(135deg,#FFB547,#FF7A3D)' : 'var(--fill)', fg: on ? '#2A1500' : 'var(--ink2)', border: on ? 'transparent' : 'var(--line2)', shadow: on ? '0 12px 24px -10px rgba(255,150,60,.8)' : 'none' };
    }),
    people: ([['adults', t('Adults'), t('13–59 years'), 'ph-user', 'var(--g)'], ['kids', t('Kids'), t('Under 12 · lower fares and meals'), 'ph-baby', 'var(--amb)'], ['elders', t('Elders'), t('60+ · altitude care on high passes'), 'ph-person-simple-walk', 'var(--cor)']] as const)
      .map(([k, label, sub, icon, color]) => ({ key: k, label, sub, icon, color, value: `${s[k]}`, dec: () => api.setPeople(k, -1), inc: () => api.setPeople(k, 1) })),
    // How many rooms: the suggested number, or the traveller's own.
    roomCtl: (() => { const rp = roomPlan(s), own = s.roomCount != null && s.roomCount !== rp.auto;
      return { n: rp.r, own, crowded: rp.crowded, suggested: t('Suggested {n}', { n: rp.auto }), dec: () => set({ roomCount: Math.max(1, rp.r - 1) === rp.auto ? null : Math.max(1, rp.r - 1), pickId: null }), inc: () => set({ roomCount: Math.min(20, rp.r + 1) === rp.auto ? null : Math.min(20, rp.r + 1), pickId: null }),
        reset: own ? () => set({ roomCount: null, pickId: null }) : null,
        note: rp.crowded ? t('Crowded: {people} people in {rooms}. Extra beds are added, but think about another room.', { people: rp.people, rooms: rp.r > 1 ? t('{n} rooms', { n: rp.r }) : t('{n} room', { n: rp.r }) }) : rp.extra ? (rp.extra > 1 ? t('{n} extra beds added.', { n: rp.extra }) : t('{n} extra bed added.', { n: rp.extra })) : '' }; })(),
    roomOpts: ([['separate', t('Separate rooms'), t('Doubles · kids share')], ['shared', t('Family rooms'), t('Up to 4 · 1.5× rate')]] as const).map(([k, label, sub]) => {
      const on = s.rooms === k; return { key: k, label, sub, onClick: () => set({ rooms: k, roomCount: null, pickId: null }), bg: on ? 'var(--cta)' : 'var(--fill)', fg: on ? 'var(--onCta)' : 'var(--ink)', border: on ? 'transparent' : 'var(--line2)' };
    }),
    hasFamilyNote: s.vehicle === 'bike' && !!(s.kids || s.elders),
    familyNote: t('A motorbike isn’t advised with kids or elders.'),
    rates: [
      ...(s.vehicle === 'rentcar' ? [['ph-steering-wheel', t('Rent a car + driver'), t('Corolla / City · 4 seats · + PKR 2,000 driver · fuel extra'), t('PKR 12,000/day')]] : []),
      ...(s.vehicle === 'rent4x4' ? [['ph-jeep', t('Rent a 4x4 + driver'), t('Prado / Land Cruiser · 6 seats · + PKR 2,500 driver · fuel extra'), t('PKR 35,000/day')]] : []),
      ...(s.vehicle === 'coaster' ? [['ph-van', t('Rent a coaster + driver'), t('22 seats · + PKR 3,000 driver · diesel extra'), t('PKR 35,000/day')]] : []),
      ...(s.vehicle === 'public' ? [['ph-bus', t('Coach {from} → {to}', { from: c.from, to: c.to }), t('One way per adult · kids half fare'), fmt(coachFare(c))]] : []),
      ...(isAir ? [['ph-airplane-tilt', t('Flight {from} → {to}', { from: air!.dep, to: air!.arr }), t('Tentative · one way per adult · kids 75% · weather-dependent'), fmt(air!.fare)], ['ph-steering-wheel', t('Car + driver at destination'), t('Fuel included'), t('PKR 15,000/day')]] : []),
      ...(hasHub && s.vehicle !== 'suv' && s.vehicle !== 'rent4x4' ? [['ph-jeep', t('Jeep Raikot Bridge ⇄ Tato'), t('Return, per jeep, 5 seats'), 'PKR 8–10k']] : [])
    ].map(([icon, label, sub, amount]) => ({ icon, label, sub, amount })),
    hasJeeps: (c.jeeps || []).length > 0,
    jeeps: (() => {
      const sched = scheduledPlaces(c, M, freeDays(s, c));
      return (c.jeeps || []).map(([id, label, sub, rate, months]) => {
        const closed = !!months && !months.includes(M), inPlan = !closed && sched.some(p => jeepMatch([id, label], p)), k = jeepsFor(P);
        return { key: id, label: t(label), sub: k > 1 ? t('{sub} · {rate} per jeep × {k}', { sub: t(sub), rate: fmt(rate), k }) : t('{sub} · {rate} per jeep', { sub: t(sub), rate: fmt(rate) }), cta: closed ? t('Closed in {month}', { month: MON[M - 1] }) : inPlan ? t('In your plan') : t('Needs an extra day'),
          bg: inPlan ? 'var(--cta)' : 'var(--fill)', fg: inPlan ? 'var(--onCta)' : 'var(--mute)', border: inPlan ? '0' : '1px solid var(--line2)' };
      });
    })(),
    // The way there in Google Maps, through each night's town (up to nine stops), for turn-by-turn directions.
    routeLink: (() => {
      if (isAir) return '';
      const nights = plan.days.filter(d => (d.kind === 'drive' || d.kind === 'explore' || d.kind === 'arrive') && d.stay).map(d => `${d.stay!.lat.toFixed(4)},${d.stay!.lon.toFixed(4)}`).filter((x, i, a) => a.indexOf(x) === i);
      if (!nights.length) return '';
      // Where the road changes (onto Babusar at Naran, onto the KKH at Chilas), so Google takes the same way as the plan.
      const turns = L ? [] : c.legs.filter((l, i) => i > 0 && NODES[l.a] && l.road !== c.legs[i - 1].road).map(l => `${NODES[l.a][0].toFixed(4)},${NODES[l.a][1].toFixed(4)}`);
      const dest = nights[nights.length - 1], stays = nights.slice(0, -1);
      // Keep the road-change towns first (they decide the way), then nights, in route order, at most nine.
      const order = (x: string) => { const [la, lo] = x.split(',').map(Number); return Math.hypot(la - cityOr(s.origin).lat, lo - cityOr(s.origin).lon); };
      const via = [...new Set([...turns, ...stays])].slice(0, 9).sort((a, b) => order(a) - order(b));
      return `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(c.from + ', Pakistan')}&destination=${dest}${via.length ? `&waypoints=${encodeURIComponent(via.join('|'))}` : ''}`;
    })(),
    routeMap: (() => {
      const legs = c.legs, o = cityOr(s.origin), D = DST(s.corridor);
      const co = (n: string): [number, number] => { const q = pointAt(n); return [q.lat, q.lon]; };
      // Until the real road loads: every town, and the real bends between them (the M-2 by Bhera, not a straight line).
      const pts = isAir ? [[o.lat, o.lon], [D.lat, D.lon]] : [co(legs[0].a), ...legs.flatMap(l => [...shapeBetween(l.a, l.b, l.road), co(l.b)])];
      const la0 = Math.min(...pts.map(p => p[0])), la1 = Math.max(...pts.map(p => p[0])), lo0 = Math.min(...pts.map(p => p[1])), lo1 = Math.max(...pts.map(p => p[1]));
      const kx = 0.86, aspect = 1 / 0.88; let w = Math.max(.6, (lo1 - lo0) * kx), h = Math.max(.6, la1 - la0);
      if (w / h > aspect) h = w / aspect; else w = h * aspect; w *= 1.4; h *= 1.4;
      const cx = (lo0 + lo1) / 2 * kx, cy = (la0 + la1) / 2, X = (lo: number) => ((lo * kx - (cx - w / 2)) / w) * 100, Y = (la: number) => (((cy + h / 2) - la) / h) * 100;
      const seg = (a: [number, number], b: [number, number]) => `M${X(a[1]).toFixed(2)} ${Y(a[0]).toFixed(2)}L${X(b[1]).toFixed(2)} ${Y(b[0]).toFixed(2)}`;
      const net = EDGES.map(e => [NODES[e[0]], ...shapeBetween(e[0], e[1], e[6]), NODES[e[1]]].map((p, i) => `${i ? 'L' : 'M'}${X(p[1]).toFixed(2)} ${Y(p[0]).toFixed(2)}`).join('')).join('');
      const route = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[1]).toFixed(2)} ${Y(p[0]).toFixed(2)}`).join('');
      const summer = isAir || L ? null : trip(s.corridor, s.origin, 7);
      const closed = summer ? summer.legs.filter(l => l.months && !l.months.includes(M)).map(l => seg(co(l.a), co(l.b))).join('') : '';
      const nightNodes = isAir ? [] : (c.cuts || []).map(i => legs[i].b);
      const dots = [{ p: [o.lat, o.lon] as [number, number], label: o.n, color: 'var(--g)', ring: 'rgba(46,229,157,.25)' },
        ...nightNodes.map((n, i) => ({ p: co(n), label: t('Night {n} · {place}', { n: i + 1, place: NODE_INFO[n][0] }), color: 'var(--amb)', ring: 'rgba(255,181,71,.25)' })),
        ...(L ? L.order : [s.corridor]).map(k => ({ p: [DST(k).lat, DST(k).lon] as [number, number], label: DST(k).town, color: '#FF5A72', ring: 'rgba(255,90,114,.25)' }))]
        .map((d, i) => ({ ...d, x: X(d.p[1]).toFixed(2), y: Y(d.p[0]).toFixed(2), lift: i % 2 ? '-26px' : '-6px' }));
      const groups: { name: string; hotel: string; from: number; to: number }[] = [];
      plan.days.forEach(d => { if (!d.stay) return; const g = groups[groups.length - 1]; if (g && g.name === d.stay.place) g.to = d.num!; else groups.push({ name: d.stay.place, hotel: d.stay.name, from: d.num!, to: d.num! }); });
      const roads: Record<string, { km: number; months?: number[] }> = {}; if (!isAir) legs.forEach(l => { const r = roads[l.road] || (roads[l.road] = { km: 0, months: l.months }); r.km += l.km; });
      const wxDots = rw.mapPts.map((m, i) => ({ key: `${i}`, x: X(m.lon).toFixed(2), y: Y(m.lat).toFixed(2), color: m.color, text: m.text }));
      const fuelDots = fuelPins.map(f => ({ key: f.key, x: X(f.lon).toFixed(2), y: Y(f.lat).toFixed(2), text: f.text }));
      return { net, route, closed, dots, isAir, wxDots, fuelDots, loop: !!L, line: pts as [number, number][],
        stat: L ? t('{km} km round trip · {time} driving · {n} driving days', { km: c.kmStr, time: dur(c.hours), n: c.legDays }) : isAir ? t('{from} ⇄ {to} by air · car and driver there', { from: air!.dep, to: air!.arr })
          : c.legDays > 1 ? t('{km} km · {time} driving each way · {n} driving days each way', { km: c.kmStr, time: dur(c.hours), n: c.legDays })
          : t('{km} km · {time} driving each way · {n} driving day each way', { km: c.kmStr, time: dur(c.hours), n: c.legDays }),
        nights: groups.map(g => ({ key: `${g.from}`, badge: g.from === g.to ? t('Night {n}', { n: g.from }) : t('Nights {from}–{to}', { from: g.from, to: g.to }), name: g.name, hotel: g.hotel })),
        roads: Object.entries(roads).map(([name, r]) => ({ name, km: t('{km} km', { km: fmtN(Math.round(r.km / 5) * 5 || Math.round(r.km)) }), note: r.months ? (r.months.includes(M) ? t('Open in {month}', { month: MON[M - 1] }) : t('Closed in {month}', { month: MON[M - 1] })) : '', noteC: r.months && !r.months.includes(M) ? 'var(--cor)' : 'var(--g)', hasNote: !!r.months })) };
    })(),
    tierChips: (Object.entries(TIERS) as [AppState['tier'], typeof TIERS['standard']][]).map(([k, ti]) => { const on = s.tier === k; return { key: k, label: t(ti.label), onClick: () => set({ tier: k, nightRate: null, rateOwn: false }), bg: on ? 'var(--line2)' : 'transparent', fg: on ? 'var(--ink)' : 'var(--mute)' }; }),
    langChips: LANGS.map(l => { const on = s.lang === l.id; return { key: l.id, label: l.label, on, onClick: () => { setLang(l.id); resetTripCache(); set({ lang: l.id }); }, bg: on ? 'var(--line2)' : 'transparent', fg: on ? 'var(--ink)' : 'var(--mute)' }; }),
    switchLang: () => { const next = s.lang === 'ur' ? 'en' : 'ur'; setLang(next); resetTripCache(); set({ lang: next }); },
    themeChips: THEMES.map(th => { const on = s.theme === th.id; return { key: th.id, label: t(th.label), onClick: () => set({ theme: th.id }), bg: on ? 'var(--line2)' : 'transparent', fg: on ? 'var(--ink)' : 'var(--mute)' }; }),
    steppers: [
      { key: 'a', label: t('Adults'), value: `${s.adults}`, dec: () => api.setPeople('adults', -1), inc: () => api.setPeople('adults', 1) },
      { key: 'k', label: t('Kids (under 12)'), value: `${s.kids}`, dec: () => api.setPeople('kids', -1), inc: () => api.setPeople('kids', 1) },
      { key: 'e', label: t('Elders (60+)'), value: `${s.elders}`, dec: () => api.setPeople('elders', -1), inc: () => api.setPeople('elders', 1) },
      // In the plan, adding a day asks what it's for (relax, explore, another place, a night on the road).
      { key: 'd', label: t('Days'), value: `${s.days}`, dec: () => s.screen === 'app' && s.days > 1 ? set({ sheet: 'lessdays', lessTo: s.days - 1, settings: false }) : set({ days: Math.max(1, s.days - 1), daysSet: true }), inc: () => s.screen === 'app' && s.days < 14 ? set({ sheet: 'moredays', addDays: 1, settings: false }) : set({ days: Math.min(14, s.days + 1), daysSet: true }) },
      { key: 'b', label: t('Budget cap'), value: capOn ? `${Math.round(s.cap / 1000)}k` : t('None'), dec: () => capOn && set(s.cap <= 40000 ? { capOn: false } : { cap: Math.max(40000, s.cap - 10000) }), inc: () => set(capOn ? { cap: s.cap + 10000 } : { capOn: true, cap: Math.max(40000, Math.ceil(total / 5000) * 5000) }) }
    ],
    helplines: [['1122', t('Rescue')], ['15', t('Police')], ['130', t('Motorway Police')], ['115', t('Edhi Ambulance')]].map(([num, label]) => ({ num, label, href: `tel:${num}` })),
    hotels: stays.list.map(h => ({ ...h, tierC: tierC[h.tier] || 'var(--sky)', grad: tierG[h.tier] || 'linear-gradient(135deg,#6FD3FF,#3B8DFF)' })),
    tabs: ([['home', 'ph-squares-four', t('Overview')], ['trip', 'ph-path', t('Plan')], ['map', 'ph-map-trifold', t('Map')], ['budget', 'ph-wallet', t('Budget')], ['prepare', 'ph-backpack', t('Prepare')]] as const).map(([k, icon, label]) => {
      const on = s.tab === k; return { key: k, icon, label, bg: on ? 'linear-gradient(135deg,rgba(46,229,157,.22),rgba(25,194,184,.12))' : 'transparent', fg: on ? 'var(--g)' : 'var(--mute)', onClick: () => set({ tab: k }) };
    }),
    pillA: isAir ? t('{from} ⇄ {to} by air', { from: air!.dep, to: air!.arr }) : t('{km} km by road', { km: c.kmStr }),
    pillB: isAir ? (air!.pp ? t('~1 h flight + coach to airport') : t('~1 h flight')) : c.hrs,
    pillIcon: isAir ? 'ph-airplane-tilt' : 'ph-path',
    tripSummary: [dayLabel(s.startDate, 0), s.adults > 1 ? t('{n} adults', { n: s.adults }) : t('{n} adult', { n: s.adults }), !s.kids ? '' : s.kids > 1 ? t('{n} kids', { n: s.kids }) : t('{n} kid', { n: s.kids }),
      !s.elders ? '' : s.elders > 1 ? t('{n} elders', { n: s.elders }) : t('{n} elder', { n: s.elders }), t(VEH[s.vehicle].short), t(TIERS[s.tier].label), t('{n} days', { n: s.days })].filter(Boolean).join(' · '),
    // Who and how, for the plan header (the trip card shows the dates and days).
    tripWho: [s.adults > 1 ? t('{n} adults', { n: s.adults }) : t('{n} adult', { n: s.adults }), !s.kids ? '' : s.kids > 1 ? t('{n} kids', { n: s.kids }) : t('{n} kid', { n: s.kids }), !s.elders ? '' : s.elders > 1 ? t('{n} elders', { n: s.elders }) : t('{n} elder', { n: s.elders }), t(VEH[s.vehicle].short), t(TIERS[s.tier].label)].filter(Boolean).join(' · ')
  };
  // Before, during and after the trip (see src/view-trip.ts).
  const pack = (() => { try { return (JSON.parse(localStorage.getItem('safarco-pack:' + s.corridor + '|' + s.startDate) || '[]') as string[]).filter(k => rw.pack.some(p => p.key === k)).length; } catch { return 0; } })();
  const tripRun = tripMode({ s, set, days: view.plan.days, edits, road: roadLine, points: rPoints, dest: { lat: D.lat, lon: D.lon, town: D.town, name: D.name },
    planned: budget.segs.map(x => ({ key: x.key, val: x.val })), total, km: c.km, isAir, mtn: c.mtnKm > 0, remote: c.mtnKm >= REMOTE_KM, packDone: pack, packTotal: rw.pack.length, toggleOffline: api.toggleOffline });
  // After the first saved or locked trip: offer to put SafarCo on the home screen (once, until dismissed).
  const install = s.screen === 'app' && !wasDismissed() && offerInstallNow() ? {
    ios: false,
    install: () => { startInstall(); },
    dismiss: () => dismissInstall()
  } : null;
  // ---- "What's the extra day for?": relax, explore more, another place, or a night on the road ----
  const moreDays = s.sheet === 'moredays' ? (() => {
    const n = Math.max(1, Math.min(14 - s.days, s.addDays || 1)), days = Math.min(14, s.days + n), places = L ? L.order : [s.corridor];
    const go = (p: Partial<AppState>, toast: string) => set({ ...p, days, daysSet: true, sheet: 'none', dayOpen: null, toast });
    const nDays = n === 1 ? t('1 more day') : t('{n} more days', { n });
    const seen = new Set(view.plan.days.flatMap(d => d.stops.map(x => x.label)));
    const relax = places.map(k => ({ key: 'rest:' + k, icon: 'ph-coffee', title: t('Relax in {place}', { place: DST(k).name }),
      sub: n === 1 ? t('A rest day: no driving, nothing scheduled') : t('{n} rest days: no driving, nothing scheduled', { n }),
      apply: () => go({ rest: { ...(s.rest || {}), [k]: (s.rest?.[k] || 0) + n } }, t('{days} in {place}, to rest.', { days: nDays, place: DST(k).name })) }));
    const explore = places.map(k => {
      const more = (DST(k).places || []).filter(p => inM(M, p[3]) && !seen.has(p[0]) && !/^Top sights in|^Where to eat in/.test(p[0])).slice(0, 3).map(p => p[0]);
      return { key: 'more:' + k, icon: 'ph-binoculars', title: t('Explore more of {place}', { place: DST(k).name }),
        sub: more.length ? t('Not in your plan yet: {list}', { list: more.join(', ') }) : t('More time at the places you like, or a day trip nearby'),
        apply: () => go({}, t('{days} to explore {place}.', { days: nDays, place: DST(k).name })) };
    });
    // Another place, only if it fits in the days being added.
    const add = (s.extra || []).length >= 3 ? [] : tripPlaces.options.filter(o => { const c2 = circuit({ ...s, days, extra: [...(s.extra || []), o.key] }); return !!c2 && c2.minDays <= days; }).slice(0, 3)
      .map(o => ({ key: 'add:' + o.key, icon: 'ph-map-pin-plus', title: t('Add {place}', { place: o.name }), sub: o.sub,
        apply: () => go({ extra: [...(s.extra || []), o.key].slice(0, 3), building: Date.now(), tab: 'home', pickId: null }, t('{place} is added to your trip.', { place: o.name })) }));
    // A night on the way, for the longest drive.
    const longDay = view.plan.days.map((d, i) => ({ d, i, h: d.track && d.kind !== 'explore' ? d.track.legs.reduce((a, l) => a + l.h, 0) : 0 })).filter(x => x.h >= 7 && x.d.roadNight?.options.length && !x.d.roadNight.chosen).sort((a, b) => b.h - a.h)[0];
    const brk = longDay ? [{ key: 'break', icon: 'ph-bed', title: t('A night in {place} on the way', { place: longDay.d.roadNight!.options[0].town }),
      sub: t('Day {n}: {title}, {time} at the wheel', { n: longDay.i + 1, title: longDay.d.title, time: dur(longDay.h) }),
      apply: () => set({ breaks: [...s.breaks, `${longDay.d.roadNight!.dir}:${longDay.d.roadNight!.options[0].node}`], days: s.days + 1, daysSet: true, dayOpen: null,
        ...(n > 1 ? { addDays: n - 1 } : { sheet: 'none' }), toast: t('A night in {place} is in the plan.', { place: longDay.d.roadNight!.options[0].town }) }) }] : [];
    const auto = [{ key: 'auto', icon: 'ph-magic-wand', title: t('Let SafarCo decide'), sub: t('Used where it fits best: more sightseeing, or a free day'), apply: () => go({}, t('{days} added.', { days: nDays })) }];
    return { n, from: s.days, totals: Array.from({ length: 14 - s.days }, (_, i) => s.days + 1 + i), setN: (k: number) => set({ addDays: k }), close: () => set({ sheet: 'none' }),
      sections: [{ key: 'relax', title: t('Relax'), items: relax }, { key: 'explore', title: t('Explore more'), items: explore }, { key: 'add', title: t('Add a place'), items: add },
        { key: 'break', title: t('Break the long drive'), items: brk }, { key: 'auto', title: '', items: auto }].filter(x => x.items.length) };
  })() : null;

  // ---- The room rate: the usual rates to pick from, or the traveller's own figure ----
  const RATES: { key: string; tier: AppState['tier']; night: number; label: string; sub: string }[] = [
    { key: 'bp', tier: 'backpacker', night: TIERS.backpacker.night, label: t('Backpacker'), sub: t('Guest house or hostel') },
    { key: 'st1', tier: 'standard', night: TIERS.standard.night, label: t('Standard'), sub: t('A simple, clean hotel') },
    { key: 'st2', tier: 'standard', night: Math.round(TIERS.standard.night * 1.5 / 500) * 500, label: t('Standard plus'), sub: t('A comfortable hotel with heating') },
    { key: 'pr', tier: 'premium', night: TIERS.premium.night, label: t('Premium'), sub: t('A top hotel or resort') }];
  const cur = s.nightRate && s.nightRate > 0 ? s.nightRate : TIERS[s.tier].night;
  const listed = [...new Map(plan.days.flatMap(d => d.stay ? trustedAt(d.stay.lat, d.stay.lon) : []).filter(h => h.price > 0).map(h => [h.id, h])).values()];
  const roomRate = {
    value: fmt(cur), own: !!(s.nightRate && s.rateOwn), sf,
    disclaimer: t('These are suggested rates to plan with. Hotels listed on SafarCo show their own, updated rates in each night’s plan.'),
    listed: listed.length ? (listed.length === 1 ? t('1 SafarCo hotel on your route shows its updated rate: {list}', { list: `${listed[0].name} (${fmt(listed[0].price)})` })
      : t('{n} SafarCo hotels on your route show their updated rates: {list}', { n: listed.length, list: listed.slice(0, 3).map(h => `${h.name} (${fmt(h.price)})`).join(', ') })) : '',
    note: s.nightRate && s.rateOwn ? t('Your own rate, used as it is.') : sf !== 1 ? t('A room a night, before the season: {pct} in {month}.', { pct: sf > 1 ? `+${Math.round((sf - 1) * 100)}%` : `−${Math.round((1 - sf) * 100)}%`, month: MONTH_FULL[M - 1] }) : t('A room a night. Prices vary by town and date; set your own if you know it.'),
    presets: RATES.map(r => { const on = !s.rateOwn && r.tier === s.tier && cur === r.night; return { key: r.key, label: r.label, sub: r.sub, amount: fmt(r.night), on,
      apply: () => set({ tier: r.tier, nightRate: r.night === TIERS[r.tier].night ? null : r.night, rateOwn: false, flash: 'budget' }) }; }),
    setOwn: (n: number) => set({ nightRate: Math.max(500, Math.min(500000, Math.round(n / 100) * 100)), rateOwn: true }),
    reset: () => set({ nightRate: null, rateOwn: false })
  };

  // ---- "Which day should go?": a rest day, a free day, a little less sightseeing, a long drive, or a place ----
  // ---- A day on the way home: leave the destination a day earlier and spend it in a place the road passes ----
  // ---- From abroad: days in the arrival city first, and the airport to fly home from ----
  const flights = !s.abroad || !s.origin ? null : (() => {
    const A = s.origin!, n = cityDaysOf(s), extra = abroadExtraDays(s), canCity = cityDaysOf({ ...s, cityDays: 1 }) > 0;
    // In the plan, the trip grows or shrinks by the days these take, and updates in place. While planning, it's just remembered.
    const go = (p: { cityDays?: number; flyOut?: string | null }, toast: string) => { const nx = { ...s, ...p }, add = abroadExtraDays(nx) - extra;
      set(s.screen === 'app' ? { ...p, days: Math.max(1, Math.min(21, s.days + add)), daysSet: true, dayOpen: null, toast } : p); };
    const where = s.airAuto && s.screen !== 'app' ? t('the city you land in') : A;
    return {
      city: A, canCity, cityDays: n,
      cityTitle: t('Days in {city} first', { city: where }),
      cityLabel: n === 0 ? t('None') : n === 1 ? t('1 day in {city}', { city: where }) : t('{n} days in {city}', { n, city: where }),
      less: n > 0 ? () => go({ cityDays: n - 1 }, n - 1 ? t('{n} days in {city} first.', { n: n - 1, city: A }) : t('Straight from the airport to your trip.')) : null,
      more: canCity && n < 5 ? () => go({ cityDays: n + 1 }, t('{n} days in {city} first.', { n: n + 1, city: A })) : null,
      out: flyOutOf(s) || A, hint: !n && (flyOutOf(s) || A) === A,
      outChips: AIR_IN.map(c => ({ key: c, label: c === A ? (s.airAuto && s.screen !== 'app' ? t('Where I land') : t('{city}, where you land', { city: c })) : c, on: (flyOutOf(s) || A) === c,
        onClick: () => go({ flyOut: c === A ? null : c }, c === A ? t('Flying home from {city}.', { city: c }) : t('Flying home from {city}: the trip goes on from there.', { city: c })) }))
    };
  })();

  const homeStop = view.isAir ? null : (() => {
    const cur = s.homeStop ? DST(s.homeStop) : null;
    const options = cur ? [] : homeStopsFor(s).map(x => ({ key: x.id, title: t('A day in {place} on the way home', { place: x.name }),
      sub: x.add === 0 ? t('Leave {dest} a day earlier. Still {days} days.', { dest: DST(s.corridor).name, days: s.days }) : x.add === 1 ? t('1 more day: a {days}-day trip.', { days: s.days + 1 }) : t('{n} more days: a {days}-day trip.', { n: x.add, days: s.days + x.add }),
      apply: () => set({ homeStop: x.id, days: s.days + x.add, daysSet: true, dayOpen: null, building: Date.now(), tab: 'home', toast: t('A day in {place} on the way home.', { place: x.name }) }) }));
    const exploreDays = view.plan.days.filter(d => d.kind === 'explore').length;
    if (!cur && !options.length) return null;
    return { current: cur ? cur.name : null, remove: () => set({ homeStop: null, dayOpen: null, toast: t('{place} is off the way home.', { place: cur ? cur.name : '' }) }), options,
      early: exploreDays > 1 && !cur ? { title: t('Come home a day early'), sub: t('One day less in {dest}: a {days}-day trip.', { dest: DST(s.corridor).name, days: s.days - 1 }), apply: () => set({ days: s.days - 1, daysSet: true, dayOpen: null, toast: t('One day less.') }) } : null };
  })();

  // ---- A tight trip: long driving days. Offer the relaxed version (a night on the way, a day more each) ----
  const relax = (() => {
    if (view.isAir) return null;
    const long = view.plan.days.filter(d => (d.kind === 'drive' || d.kind === 'return') && d.track && d.roadNight?.options.length && !d.roadNight.chosen)
      .map(d => ({ d, h: d.track!.legs.reduce((a, l) => a + l.h, 0) })).filter(x => x.h >= TIGHT_H);
    if (!long.length) return null;
    // Nights on the way use spare explore days first (one is always kept for the place); only the rest are new days.
    const explore = view.plan.days.filter(d => d.kind === 'explore').length, n = long.length, add = Math.max(0, n - Math.max(0, explore - 1));
    if (s.days + add > 14) return null;
    const breaks = long.map(x => `${x.d.roadNight!.dir}:${x.d.roadNight!.options[0].node}`), places = [...new Set(long.map(x => x.d.roadNight!.options[0].town))].join(', ');
    const time = dur(Math.max(...long.map(x => x.h))), fewer = n - add;
    return {
      title: n === 1 ? t('A tight trip: 1 long driving day') : t('A tight trip: {n} long driving days', { n }),
      text: add === 0
        ? (fewer === 1 ? t('Up to {time} at the wheel. Relaxed: a night in {places} on the way, in your {days} days (1 day less exploring).', { time, places, days: s.days })
          : t('Up to {time} at the wheel. Relaxed: a night in {places} on the way, in your {days} days ({n} days less exploring).', { time, places, days: s.days, n: fewer }))
        : t('Up to {time} at the wheel. Relaxed: {n} more days, with a night in {places} on the way.', { time, n: add, places }),
      cta: add === 0 ? t('Make it relaxed') : add === 1 ? t('Add 1 day') : t('Add {n} days', { n: add }),
      apply: () => set({ breaks: [...s.breaks, ...breaks], days: s.days + add, daysSet: true, dayOpen: null,
        toast: add === 0 ? t('A relaxed trip: shorter drives, same days.') : t('A relaxed trip: {n} more days, shorter drives.', { n: add }) })
    };
  })();

  function SNOW_TIPS() { return [
      ['ph-snowflake', t('Carry snow chains and practise fitting them once before you go. Shops in the last towns before the snow sell or rent them.')],
      ['ph-sun-horizon', t('Drive in daylight only. Roads freeze after sunset, so be at your hotel before dark.')],
      ['ph-phone-call', t('Check the road before you leave: Motorway Police 130 and local police. If a road is closed or heavy snow is forecast, wait a day.')],
      ['ph-car-profile', t('Low gear, slow and steady. No sudden braking or turning, keep a long gap, and don’t stop on slopes or bends.')],
      ['ph-gas-pump', t('Full tank, warm clothes, blankets, water, food, a torch and a charged power bank in the car.')],
      ['ph-warning', t('Stuck in snow? Stay with the car, keep the exhaust pipe clear of snow, and run the engine only 10 minutes an hour with a window slightly open. Fumes in a closed car can kill.')],
      ['ph-first-aid', t('In trouble, call Rescue 1122 or Motorway Police 130.')]
    ].map(([icon, text]) => ({ icon, text })); }

  // ---- Snow watch: when snow is expected at a winter place in the next 16 days, and the days to go ----
  const snowWatch = (() => {
    const Dw = DST(s.corridor), today = isoAdd(0);
    // The week's weather for any trip; the snow advice where snow is part of the picture (winter, 5,000 ft and up).
    const winter = (Dw.ft || 0) >= SNOW_FT && snowSeason(today);
    const url = snowUrl(Dw.lat, Dw.lon, Dw.ft || 0), e = snowData(url);
    if (e.status !== 'ok') return { url, loading: e.status === 'loading', place: Dw.name, strip: [], summary: '', best: null, yours: '', later: '', model: '', height: '', snowy: false, range: '', far: false };
    const week = readWeek(e.data), days = week.map(d => ({ iso: d.iso, cm: d.snow, lo: d.lo })), adv = snowAdvice(days, BUSY_WEEKENDS.has(s.corridor)), anySnow = adv.spells.length > 0;
    const end = isoOff(s.startDate, s.days - 1), mine = days.filter(d => d.cm >= 1 && d.iso >= s.startDate && d.iso <= end);
    const WX_ICON = { snow: 'ph-snowflake', rain: 'ph-cloud-rain', sun: 'ph-sun', part: 'ph-cloud-sun', cloud: 'ph-cloud', fog: 'ph-cloud-fog' } as const;
    const short = (iso: string) => dayLabel(iso, 0).split(' ').slice(0, 3).join(' ');
    const span = (x: { from: string; to: string }) => x.from === x.to ? short(x.from) : t('{from} to {to}', { from: short(x.from), to: short(x.to) });
    // The day you reach the place: the plan's first night there.
    const reach = Math.max(0, view.plan.days.findIndex(d => d.stay && d.stay.town === Dw.town));
    const b = adv.best;
    return {
      url, loading: false, place: Dw.name,
      strip: week.map(d => ({ key: d.iso, day: dayLabel(d.iso, 0).split(' ')[0], date: d.iso.slice(8).replace(/^0/, ''), icon: WX_ICON[d.kind], kind: d.kind,
        hi: d.hi == null ? '' : `${Math.round(d.hi)}°`, lo: d.lo == null ? '' : `${Math.round(d.lo)}°`,
        amount: d.snow >= 1 ? t('{n} cm', { n: Math.round(d.snow) }) : d.rain >= 1 ? t('{n} mm', { n: Math.round(d.rain) }) : '',
        mine: d.iso >= s.startDate && d.iso <= end, best: !!b && d.iso === b.iso })),
      model: e.model, height: t('{ft} ft', { ft: fmtN(Dw.ft || 0) }), snowy: anySnow || winter,
      summary: !winter && !anySnow ? '' : adv.spells.length ? t('Snow expected at {place}: {when}.', { place: Dw.name, when: adv.spells.slice(0, 3).map(x => t('{days} (about {cm} cm)', { days: span(x), cm: x.cm })).join(', ') })
        : t('No snow in the forecast at {place} for the next 7 days.', { place: Dw.name }),
      // Trips more than a week away: too early for a snow forecast.
      // This week, not the trip's dates: say both, plainly.
      range: t('{from} to {to}', { from: short(week[0].iso), to: short(week[week.length - 1].iso) }),
      far: s.startDate > week[week.length - 1].iso,
      later: s.startDate > week[week.length - 1].iso ? t('This is this week’s weather. Your trip is {from} to {to}: its forecast comes from {date}, so check again then.', { from: short(s.startDate), to: short(end), date: short(isoOff(s.startDate, -6)) }) : '',
      best: b ? {
        text: [s.startDate > week[week.length - 1].iso ? t('Want to go sooner?') : '', b.heavy ? t('Arrive {date}: two days after heavy snow, when the roads have been cleared.', { date: short(b.iso) }) : t('Arrive {date}: the day after the snow stops. Fresh snow, and roads being cleared.', { date: short(b.iso) }),
          b.moved ? t('A weekday: weekends here bring traffic jams in snow.') : '', b.intoNext ? t('More snow may follow that day, so keep a day spare.') : ''].filter(Boolean).join(' '),
        cta: isoOff(s.startDate, reach) === b.iso ? '' : s.startDate > week[week.length - 1].iso ? t('Move my trip to {date}', { date: short(b.iso) }) : t('Plan for {date}', { date: short(b.iso) }),
        apply: () => { const st = isoOff(b.iso, -reach); set({ startDate: st < today ? today : st, dayOpen: null, toast: t('Dates moved: you reach {place} on {date}.', { place: Dw.name, date: short(b.iso) }) }); }
      } : null,
      yours: mine.length ? t('Snow on your dates: {days}. Don’t drive while it snows hard, start early, be off the road by dark, and carry chains.', { days: mine.map(d => t('{day} ({cm} cm)', { day: short(d.iso), cm: Math.round(d.cm) })).join(', ') }) : '',
    };
  })();

  // ---- Snow on mountain roads in your own car: suggest a 4x4 with a local driver, and how to drive if you still go ----
  const snow = view.isAir || !(view.wx.snowy || snowWatch?.yours) || !(c.mtnKm > 0) ? null : {
    own: ['sedan', 'suv', 'bike'].includes(s.vehicle),
    title: t('Snow likely on your mountain roads'),
    text: t('Snow and ice are hard for drivers who don’t drive them every winter. Many travellers hire a 4x4 with a local driver, or park and take a local jeep for the snowy part.'),
    cta: t('Hire a 4x4 with driver'),
    apply: () => set({ vehicle: 'rent4x4', toast: t('Changed to a hired 4x4 with driver. You can change it back in the trip settings.') }),
    tips: SNOW_TIPS()
  };
  // ---- Winter roads: chains, or park at a town and take a local jeep, or not by road in winter (engine/winter.ts) ----
  const winterRoad = (() => {
    const r = view.isAir ? null : winterRule(s.corridor, M, s.vehicle, !!(view.wx.snowy || snowWatch?.yours)); if (!r) return null;
    const place = DST(s.corridor).name, price = fmt(WINTER_JEEP_DAY), note = r.note ? t(r.note) : '';
    if (r.kind === 'switch') {
      const on = !!winterSwitch(s);
      return { kind: r.kind, title: t('Winter road: local jeep from {town}', { town: r.at! }),
        text: [on ? t('In your plan: park at {town} and go on to {place} by local jeep, about {price} a day (estimate).', { town: r.at!, place: r.beyond!, price })
          : t('In winter, drive to {town}, park, and take a local jeep to {place}: the road beyond is steep and icy. About {price} a day for a jeep with driver (estimate).', { town: r.at!, place: r.beyond!, price }), note].filter(Boolean).join(' '),
        cta: on ? t('Remove the jeep') : t('Add the jeep to my plan'), on,
        apply: () => set({ winterJeep: !on, dayOpen: null, toast: on ? t('Jeep removed: you drive all the way.') : t('Jeep added from {town}: in your plan and budget.', { town: r.at! }) }) };
    }
    if (r.kind === 'chains') return { kind: r.kind, title: t('Winter road: chains'), text: [t('The road to {place} is usually kept open in winter. Carry chains, fit them where it’s icy, and drive in daylight.', { place }), note].filter(Boolean).join(' '), cta: '', on: false, apply: null };
    return { kind: r.kind, title: r.kind === 'fly' ? t('Winter: better to fly') : t('{place} in winter', { place }), text: note, cta: '', on: false, apply: null };
  })();

  const lessDays = s.sheet === 'lessdays' && s.days > 1 ? (() => {
    const days = s.days - 1, places = L ? L.order : [s.corridor], items: { key: string; icon: string; title: string; sub: string; apply: () => void }[] = [];
    // Going down by more than one day: each choice takes one out, and the sheet asks again until the trip is that long.
    const target = Math.max(1, Math.min(days, s.lessTo || days)), left = s.days - target;
    const go = (p: Partial<AppState>, toast: string) => set({ ...p, days, daysSet: true, sheet: days > target ? 'lessdays' : 'none', lessTo: target, dayOpen: null,
      toast: days > target ? `${toast} ${days - target === 1 ? t('1 more to take out.') : t('{n} more to take out.', { n: days - target })}` : toast });
    const labels = (ds: PlanDay[]) => new Set(ds.flatMap(d => d.stops.filter(x => x.kind === 'pin' || x.kind === 'view').map(x => x.label)));
    const now = labels(view.plan.days), lost = (st: AppState) => { const l = labels(buildPlan({ ...st, departAt: edits.times }).days); return [...now].filter(x => !l.has(x) && x !== t('Free day') && x !== t('Rest day')); };
    // A rest day the traveller asked for.
    places.filter(k => (s.rest?.[k] || 0) > 0).forEach(k => items.push({ key: 'rest:' + k, icon: 'ph-coffee', title: t('One rest day less in {place}', { place: DST(k).name }), sub: t('Nothing you planned to see is lost'),
      apply: () => { const r = { ...(s.rest || {}) }; r[k] = (r[k] || 1) - 1; if (!r[k]) delete r[k]; go({ rest: r }, t('One rest day less.')); } }));
    // A free day, or a little less sightseeing (showing what goes).
    const free = view.plan.days.some(d => d.kind === 'explore' && d.stops.some(x => x.label === t('Free day')));
    const shorter = { ...s, days }, gone = lost(shorter), anyExplore = view.plan.days.some(d => d.kind === 'explore');
    if (anyExplore && !items.length) items.push(free || !gone.length
      ? { key: 'free', icon: 'ph-calendar-minus', title: t('Drop the free day'), sub: t('Nothing you planned to see is lost'), apply: () => go({}, t('One day less.')) }
      : { key: 'less', icon: 'ph-calendar-minus', title: t('One day less sightseeing'), sub: t('You’d miss: {list}', { list: gone.slice(0, 4).join(', ') }), apply: () => go({}, t('One day less.')) });
    // Drive further in one long day instead of a night on the way.
    if (!L) view.plan.days.some((d, i) => {
      const rn = d.roadNight; if (!rn?.next || !rn.from) return false;
      const key = (n: string) => `${rn.dir}:${n}`, others = s.breaks.filter(b => !b.startsWith(rn.dir + ':')), base = drivingDays(s);
      return rn.next.filter(x => x.long).some(x => {
        const breaks = [...others, ...(rn.keep || []).map(key), ...(x.node ? [key(x.node)] : []), key('thru:' + rn.from!)];
        if (drivingDays({ ...s, breaks }) - base !== -1) return false;
        const to = x.node ? x.town : (rn.dir === 'out' ? DST(s.corridor).town : cityOr(s.origin).n);
        items.push({ key: 'long:' + i, icon: 'ph-steering-wheel', title: t('Drive on to {place} in one long day', { place: to }), sub: t('Day {n}: about {time} at the wheel, leaving at 4:30 am{dark}', { n: i + 1, time: dur(x.h), dark: x.dark ? t(', in after dark') : '' }),
          apply: () => go({ breaks }, t('A long day to {place}, and one day less.', { place: to })) });
        return true;
      });
    });
    // Skip one of the places on a circuit.
    (s.extra || []).forEach(k => items.push({ key: 'skip:' + k, icon: 'ph-map-pin-simple-area', title: t('Skip {place}', { place: DST(k).name }), sub: t('Back to {places}', { places: places.filter(x => x !== k).map(x => DST(x).name).join(' + ') }),
      apply: () => go({ extra: (s.extra || []).filter(x => x !== k), building: Date.now(), tab: 'home' }, t('{place} is off the trip.', { place: DST(k).name })) }));
    if (left > 1) items.push({ key: 'auto', icon: 'ph-magic-wand', title: t('Let SafarCo decide'), sub: t('Free time and sightseeing are trimmed to fit; the plan shows anything that’s short'),
      apply: () => set({ days: target, daysSet: true, sheet: 'none', dayOpen: null, toast: t('A {n}-day trip now.', { n: target }) }) });
    const need = L ? L.minDays : c.minDays, short = target < need;
    return { from: s.days, target, left, totals: Array.from({ length: s.days - 1 }, (_, i) => s.days - 1 - i), setTarget: (k: number) => set({ lessTo: k }), close: () => set({ sheet: 'none' }), items, note: short && !items.some(x => x.key.startsWith('long') || x.key.startsWith('skip')) ? t('{days} days is less than this trip needs by road ({n} days). Try a long driving day, or fewer places.', { days: target, n: need }) : '' };
  })() : null;

  // ---- Adding a place that needs more days: more days, or add it anyway, or not now ----
  const askAdd = s.askAdd ? (() => {
    const id = s.askAdd, c2 = circuit({ ...s, extra: [...(s.extra || []), id] }), need = c2 ? c2.minDays : s.days, more = Math.min(14, need) - s.days, name = DST(id).name;
    const add = (p: Partial<AppState>) => set({ ...p, extra: [...(s.extra || []), id].slice(0, 3), askAdd: null, pickId: null, building: Date.now(), tab: 'home' });
    return { title: t('Add {place}?', { place: name }), text: t('{places} needs at least {n} days. Your trip has {days}.', { places: [...(L ? L.order : [s.corridor]), id].map(k => DST(k).name).join(' + '), n: need, days: s.days }),
      options: [
        ...(need <= 14 ? [{ key: 'days', icon: 'ph-calendar-plus', title: more === 1 ? t('Add 1 day and {place}', { place: name }) : t('Add {n} days and {place}', { n: more, place: name }), sub: t('A {n}-day trip, with time for everything', { n: need }), apply: () => add({ days: need, daysSet: true }) }] : []),
        { key: 'tight', icon: 'ph-lightning', title: t('Add {place} in {n} days anyway', { place: name, n: s.days }), sub: t('Long drives and less time at each place; the plan will show what’s short'), apply: () => add({}) },
        { key: 'no', icon: 'ph-x', title: t('Not now'), sub: t('Keep the plan as it is'), apply: () => set({ askAdd: null }) }] };
  })() : null;

  // ---- The overview: the plan in four cards (days, map, budget, getting ready) ----------------
  const overview = (() => {
    const days = view.plan.days, first = days[0], last = days[days.length - 1], rp = roomPlan(s);
    const driving = days.filter(d => d.track && d.kind !== 'explore'), explore = days.filter(d => d.kind === 'explore').length;
    const longest = Math.max(0, ...driving.map(d => d.track!.legs.reduce((a, l) => a + l.h, 0)));
    const people = s.groupSize > 1 ? t('{n} people', { n: s.groupSize }) : t('{n} person', { n: 1 });
    const road = LIVE.route[planRoadKey(s)];
    const line: [number, number][] = road && road.status === 'ok' ? road.data.coords.map(([lon, lat]) => [lat, lon] as [number, number]) : view.routeMap.line;
    const KIND: Record<string, string> = { drive: 'ph-car-profile', return: 'ph-house-line', explore: 'ph-mountains', fly: 'ph-airplane-tilt', transfer: 'ph-van', arrive: 'ph-airplane-landing' };
    const g = tripRun.getReady, warn = view.seasonNotes.filter(n => n.color === 'var(--cor)').slice(0, 2).map(n => n.text);
    const todo = g ? g.groups.flatMap(x => x.tasks).filter(k => !k.done).slice(0, Math.max(1, 3 - warn.length)).map(k => k.text) : [];
    const wx = rw.destDays, lo = wx.length ? Math.min(...wx.map(x => x.lo ?? 99)) : null, hi = wx.length ? Math.max(...wx.map(x => x.hi ?? -99)) : null;
    return {
      title: t('Your {place} trip is ready', { place: L ? stopNames.join(' & ') : D.name }), route: `${c.from} → ${c.to}`,
      photo: view.photo?.src || view.cardPhoto,
      strip: [days.length === 1 ? t('1 day') : t('{n} days', { n: days.length }), people, rp.r > 1 ? t('{n} rooms', { n: rp.r }) : t('{n} room', { n: 1 }), t(VEH[s.vehicle].short), first && last ? (first.date === last.date ? first.date : `${first.date} – ${last.date}`) : ''].filter(Boolean),
      days: days.map((d, i) => ({ key: String(i), num: i + 1, icon: KIND[d.kind] || 'ph-map-pin', title: d.title, date: d.date || '', kind: d.kind })),
      facts: [driving.length === 1 ? t('1 driving day') : t('{n} driving days', { n: driving.length }), explore ? (explore === 1 ? t('1 day to explore') : t('{n} days to explore', { n: explore })) : '', longest > 0.5 ? t('Longest drive {time}', { time: dur(longest) }) : ''].filter(Boolean),
      map: { line, dots: view.routeMap.dots.map(d => ({ p: d.p, label: d.label, color: d.color })), stat: isAir ? view.pillA : t('{km} km · {time} driving', { km: c.kmStr, time: dur(c.hours) }), via: isAir ? '' : c.via, live: !!(road && road.status === 'ok') },
      budget: { total: fmt(Math.round(total / 100) * 100), each: s.groupSize > 1 ? t('{amount} each', { amount: fmt(Math.round(total / s.groupSize / 100) * 100) }) : '', segs: budget.segs.map(x => ({ key: x.key, label: x.label, pct: x.pct, color: x.color, amount: x.amount })),
        cap: capOn ? (total <= s.cap ? { ok: true, text: t('Within your budget of {amount}', { amount: fmt(s.cap) }) } : { ok: false, text: t('{amount} over your budget', { amount: fmt(total - s.cap) }) }) : null },
      ready: { countdown: g ? g.countdown : '', done: g ? g.done : 0, total: g ? g.total : 0, warn, todo,
        weather: lo != null && hi != null && lo < 90 && hi > -90 ? t('{place}: {lo}° to {hi}° on your dates', { place: D.town, lo, hi }) : '' },
      open: (tab: 'trip' | 'map' | 'budget' | 'prepare') => set({ tab }),
      share: api.shareCard
    };
  })();
  return { ...view, trip: tripRun, install, overview, moreDays, askAdd, lessDays, roomRate, relax, homeStop, snow, flights, snowWatch, winterRoad,
    /** Driving in snow: for a snowy trip, or snow forecast on its dates. */
    snowTips: snow ? snow.tips : snowWatch?.yours ? SNOW_TIPS() : null };
}
export type View = ReturnType<typeof buildView>;
