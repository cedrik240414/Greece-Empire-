// Server-Konfiguration: Primärer Server zuerst, danach Fallbacks.
// Wird das Spiel direkt vom Cloudflare Worker ausgeliefert, wird automatisch der eigene Ursprung genutzt.
window.GE_CONFIG = {
  servers: [
    // 'https://greece-empire.DEIN-NAME.workers.dev',
    // 'https://greece-empire-fallback.DEIN-NAME.workers.dev',
  ],
};
