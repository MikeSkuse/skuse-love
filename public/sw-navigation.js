// Migrate visitors whose previous app shell does not know about the video page.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open('site-migrations');
    const marker = '/__video-page-cache-migration__';
    if (await cache.match(marker)) return;
    await cache.put(marker, new Response('complete'));
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clients.forEach(client => {
      const url = new URL(client.url);
      if (url.origin === self.location.origin && url.pathname === '/video') void client.navigate(client.url);
    });
  })());
});
