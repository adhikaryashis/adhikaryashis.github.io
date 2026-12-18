/**
 * First-visit loader. Two static inline scripts (their SHA-256 hashes are added
 * to the CSP at build), no React dependency, so the loader never waits on
 * hydration:
 *
 *  1. LOADER_FLAG — in <head>, before first paint: marks `html.is-loading` on
 *     the first page view of a browser session (sessionStorage), only when JS runs.
 *  2. LOADER_SCRIPT — appended to the same <head> script; on DOMContentLoaded it
 *     tracks fonts, eager images and the window load event, drives the progress
 *     bar, then reveals the page. (React never sees a <script> in <body>.)
 *
 * The page underneath is fully rendered (never opacity:0), so LCP is unaffected
 * by the overlay, and the content is always there without JavaScript. Caps:
 * at least MIN_MS so it never flickers, at most MAX_MS so slow networks never
 * wait on it; a CSS failsafe hides it even if the script never runs.
 */

export const LOADER_SESSION_KEY = 'studio-loaded';
export const LOADER_DONE_EVENT = 'studio:loaded';
export const LOADER_MIN_MS = 650;
export const LOADER_MAX_MS = 3200;

export const LOADER_FLAG = `try{if(!sessionStorage.getItem('${LOADER_SESSION_KEY}'))document.documentElement.classList.add('is-loading')}catch(e){}`;

export const LOADER_SCRIPT = `(function(){var d=document.documentElement;if(!d.classList.contains('is-loading'))return;function run(){var t0=performance.now(),done=false,tasks=[];if(document.fonts&&document.fonts.ready)tasks.push(document.fonts.ready);Array.prototype.forEach.call(document.images,function(i){if(i.complete||i.loading==='lazy')return;tasks.push(new Promise(function(r){i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true})}))});tasks.push(new Promise(function(r){if(document.readyState==='complete')r();else addEventListener('load',r,{once:true})}));var n=0,total=tasks.length;function set(f){d.style.setProperty('--load',String(f));d.style.setProperty('--load-pct',String(Math.round(f*100)))}function step(){n++;set(n/total)}function finish(){if(done)return;done=true;set(1);setTimeout(function(){d.classList.remove('is-loading');d.classList.add('is-loaded');d.style.removeProperty('--load');d.style.removeProperty('--load-pct');try{sessionStorage.setItem('${LOADER_SESSION_KEY}','1')}catch(e){}dispatchEvent(new Event('${LOADER_DONE_EVENT}'))},Math.max(0,${LOADER_MIN_MS}-(performance.now()-t0)))}tasks.forEach(function(t){t.then(step,step)});Promise.all(tasks).then(finish,finish);setTimeout(finish,${LOADER_MAX_MS})}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run()})();`;
