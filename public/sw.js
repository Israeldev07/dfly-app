// Service worker de Dfly: solo muestra las notificaciones push (no guarda nada en caché).
// El servidor envía { title, body, url, tag } desde src/modules/messaging/push.ts.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "Dfly";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon.png",
      badge: "/icon.png",
      tag: data.tag,
      vibrate: [120, 60, 120],
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Solo rutas de Dfly: nunca abre un sitio externo aunque el mensaje traiga otra URL.
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin + "/";
  // Si ya hay una pestaña en esa misma página, se enfoca; si no, se abre una nueva. Nunca se cambia otra
  // pestaña de Dfly (podría estar en el checkout con el formulario a medias).
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const same = windows.find((w) => {
        const u = new URL(w.url);
        return u.origin + u.pathname === new URL(url).origin + new URL(url).pathname;
      });
      return same ? same.focus() : self.clients.openWindow(url);
    }),
  );
});
