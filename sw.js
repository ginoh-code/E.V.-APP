// Archivo de servicio de E.V. No guarda copias: así siempre se carga la última versión.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
