/* KataGrowth service worker: recebe Web Push e abre o link do aviso.
   Sem cache de paginas (operacao sempre com dado fresco). */
self.addEventListener("push", (event) => {
  let data = { title: "KataGrowth", body: "Voce tem um novo aviso.", link: "/manager/notifications" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (_) {
    /* payload nao-JSON: usa o padrao */
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icon.svg",
      badge: "/icon.svg",
      vibrate: [200, 100, 200, 100, 400],
      data: { link: data.link },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "/manager";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(link);
          return client.focus();
        }
      }
      return clients.openWindow(link);
    }),
  );
});
