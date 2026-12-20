import { useSyncExternalStore } from 'react';

// MediDesk as an app on the phone or computer (PWA): the service worker, and the browser's "Install" offer

/** Starts the service worker (only on the built site: on the dev server it would keep old files) */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// The browser's install offer (Chrome, Edge, Android), kept until the person presses Install
let offer = null;
const listeners = new Set();
const changed = () => listeners.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    changed();
  });
}

/** Already opened as the installed app */
export const isInstalled = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
/** iPhone / iPad: no install offer there; it is Share → Add to Home Screen */
export const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream;

/** { can: the browser offers it now, ios: show the Share → Add to Home Screen hint, installed } */
export function useInstall() {
  const can = useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => Boolean(offer)
  );
  return { can, ios: isIos() && !isInstalled(), installed: isInstalled() };
}

/** Shows the browser's own install box; true when the person installed */
export async function installApp() {
  if (!offer) return false;
  const e = offer;
  offer = null;
  changed();
  e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === 'accepted';
}
