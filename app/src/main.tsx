import { createRoot } from 'react-dom/client';
import { inject } from '@vercel/analytics';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/unbounded/500.css';
import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/700.css';
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/600.css';
import '@fontsource/source-serif-4/700.css';
import '@fontsource/jetbrains-mono/500.css';
import './icons/icons.css';
import './styles.css';
import { App } from './App';
import { isAdminPath } from './adminpath';
import { Privacy, Terms } from './pages/Legal';
import { Follow } from './pages/Follow';
import { Split } from './pages/Split';
import { InstallHost } from './components/InstallSheet';
import { Site } from './site/Site';
import { expandShort, noteVisit } from './source';
import { lazy, Suspense } from 'react';
// The new website, stage 1 (its WebGL and styles load only on that page).
const Preview = lazy(() => import('./preview/Preview').then(m => ({ default: m.Preview })));
// The admin page loads only at its private address (see adminpath.ts).
const AdminPage = lazy(() => import('./pages/Admin').then(m => ({ default: m.Admin })));
const Admin = () => <Suspense fallback={null}><AdminPage /></Suspense>;

// Short links (www.safarco.pk/ig, /ig/story…) open their page with the link's tags, so visits from Instagram can be counted.
const short = expandShort(location.pathname.replace(/\/+$/, '') || '/');
if (short) history.replaceState(null, '', short);
const path = location.pathname.replace(/\/+$/, '') || '/';
// The planner is at /plan. The website is everything else, but "/" still opens the planner for the installed
// app and for trip links shared before the planner moved.
const q = new URLSearchParams(location.search), installed = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const planner = path === '/plan' || (path === '/' && !q.has('home') && (installed || q.has('trip')));
let Page = path === '/preview' ? () => <Suspense fallback={null}><Preview /></Suspense> : path === '/privacy' ? Privacy : path === '/terms' ? Terms : path === '/follow' ? Follow : path === '/split' ? Split : planner ? App : Site;
// Any other address is a website page or "Page not found", unless it is the admin's private address.
if (Page === Site && path !== '/' && await isAdminPath(path)) {
  Page = Admin;
  const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.append(robots);
}
createRoot(document.getElementById('root')!).render(<><Page /><InstallHost /></>);

if (import.meta.env.PROD) {
  // Anonymous visit counts (Vercel Web Analytics, no cookies).
  inject({ mode: 'production' });
  // Where this visit came from (Instagram, Google…), counted once per visit on the website and planner.
  if (Page === App || Page === Site) noteVisit();
  // Crash reports, at most a few per visit.
  let sent = 0;
  const report = (message: string, stack = '') => {
    if (sent++ >= 5) return;
    navigator.sendBeacon?.('/api/log', JSON.stringify({ message, stack, page: path }));
  };
  addEventListener('error', e => report(e.message, e.error?.stack));
  addEventListener('unhandledrejection', e => report(String(e.reason?.message || e.reason), e.reason?.stack));
  if ('serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support unavailable */ }); });
}

// The splash in index.html shows while SafarCo opens: once per visit (the first page of the website, the planner
// or the installed app; a tap skips it), and not on admin, legal, follow or split pages. index.html drops it when
// this visit has already seen it.
const splash = document.getElementById('splash');
if (splash) {
  if (Page === App || Page === Site) try { sessionStorage.setItem('safarco-splash-seen', '1'); } catch { /* storage blocked: it plays each time */ }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const min = Page !== App && Page !== Site ? 0 : still ? 800 : 5200;
  const hide = () => { splash.classList.add('sp-hide'); setTimeout(() => splash.remove(), 500); };
  setTimeout(hide, Math.max(0, min - performance.now()));
  // In a hurry? A tap anywhere skips it.
  splash.addEventListener('click', e => { if (!(e.target as Element).closest('a')) hide(); });
}
