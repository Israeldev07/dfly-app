// Puro: qué suscripciones push aceptamos del navegador.

/**
 * Servicios de push de los navegadores. El servidor hace un POST a la URL `endpoint` que manda el
 * navegador: sin esta lista, cualquiera podría guardar una URL interna o ajena y usar a Dfly para
 * llamarla. Chrome/Edge en Android usan FCM; Firefox, Mozilla; Edge en Windows, WNS; Safari, Apple.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.port === "" && !url.username && !url.password && PUSH_HOSTS.some((h) => h.test(url.hostname));
}
