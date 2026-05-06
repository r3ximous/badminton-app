/// <reference lib="webworker" />
import { precacheAndRoute } from 'serwist';
import { registerRoute } from 'serwist';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'serwist';

declare const self: ServiceWorkerGlobalScope;

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

precacheAndRoute(self.__WB_MANIFEST);

// Network first for API calls
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/'),
  new NetworkFirst({
    cacheName: 'api-cache',
    networkTimeoutSeconds: 3,
  })
);

// Cache first for images
registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: 'image-cache',
    plugins: [
      {
        handlerDidError: async () => {
          return new Response(
            `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
              <rect fill="#f3f4f6" width="100" height="100"/>
              <text x="50%" y="50%" text-anchor="middle" dy=".3em" fill="#9ca3af" font-size="14">
                No image
              </text>
            </svg>`,
            {
              headers: { 'Content-Type': 'image/svg+xml' },
            }
          );
        },
      },
    ],
  })
);

// Stale while revalidate for HTML
registerRoute(
  ({ request }) => request.mode === 'navigate',
  new StaleWhileRevalidate({
    cacheName: 'html-cache',
  })
);

// Cache first for everything else
registerRoute(
  ({ request }) => request.destination !== 'document',
  new CacheFirst({
    cacheName: 'static-assets',
  })
);
