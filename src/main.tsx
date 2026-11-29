import React from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App } from './App';
import { hydrateNativeStore } from './store/store';

const container = document.getElementById('root');
if (!container) throw new Error('FocusHero root element is missing.');

async function boot() {
  await hydrateNativeStore().catch(() => undefined);
  createRoot(container as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void boot();

if ('serviceWorker' in navigator && import.meta.env.PROD && !Capacitor.isNativePlatform()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline caching is a progressive enhancement; the app works without it.
    });
  });
}
