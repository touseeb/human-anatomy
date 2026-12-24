// The site has moved to bioteach.pages.dev. This removes the offline copy that the old address kept on the device.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.delete('files-1').then(() => self.registration.unregister())));
