"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** Evento de Chrome/Edge en Android (aún no está en los tipos de TypeScript). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Chrome dispara `beforeinstallprompt` una sola vez al cargar: se guarda aquí (fuera de React) para que
// la tarjeta lo encuentre aunque se monte después, al navegar a otra página.
let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function listenForInstallPrompt() {
  const onPrompt = (e: Event) => {
    e.preventDefault(); // la mostramos nosotros, con nuestro botón
    deferred = e as BeforeInstallPromptEvent;
    emit();
  };
  const onInstalled = () => {
    deferred = null;
    installed = true;
    emit();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Abre el diálogo de instalación de Android. Devuelve si el usuario aceptó. */
export async function promptInstall() {
  const event = deferred;
  if (!event) return false;
  deferred = null; // el evento solo sirve una vez
  emit();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === "accepted";
}

export type InstallMode = "android" | "ios" | null;

/** iPhone/iPad (también el iPad que se presenta como Mac). */
export function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** ¿Ya se está usando como app instalada? */
export function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Cómo se puede instalar Dfly en este dispositivo: con el botón de Android, con las instrucciones de
 * iPhone, o `null` si ya está instalada, no se puede o aún no se sabe (antes de montar).
 */
export function useInstallMode(): InstallMode {
  const hasPrompt = useSyncExternalStore(
    subscribe,
    () => deferred !== null && !installed,
    () => false,
  );
  // En el servidor no hay `navigator`: allí vale false y en el navegador se lee al hidratar.
  const ios = useSyncExternalStore(
    noopSubscribe,
    () => isIOS() && !isStandalone(),
    () => false,
  );
  if (hasPrompt) return "android";
  return ios ? "ios" : null;
}
