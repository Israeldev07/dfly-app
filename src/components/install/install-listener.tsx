"use client";

import { useEffect } from "react";
import { listenForInstallPrompt } from "./install-state";

/** En el layout raíz: guarda el aviso de instalación de Android desde la primera página que se carga. */
export function InstallListener() {
  useEffect(() => listenForInstallPrompt(), []);
  return null;
}
