self.addEventListener('push', event => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  event.waitUntil(self.registration.showNotification(
    payload.title || 'IDON Control',
    {
      body: payload.body || '',
      icon: payload.icon || '/isotipo_512.png',
      data: { url: payload.url || '/' },
    }
  ));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  if (target.origin !== self.location.origin) target.href = '/';

  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(windowClients => {
      const matchingClient = windowClients.find(client => client.url === target.href);
      return matchingClient ? matchingClient.focus() : clients.openWindow(target.href);
    }));
});
