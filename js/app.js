/**
 * NEON BLUR: OVERDRIVE - Application Bootstrapper
 * Inicializa la capa de aplicación, gestiona visibilidad y soporte PWA.
 */
(() => {
  "use strict";

  const AppConfig = {
    name: "NEON BLUR: OVERDRIVE",
    version: "1.0.0",
    engine: "Three.js r128"
  };

  window.NeonBlurApp = {
    config: AppConfig,
    init() {
      document.title = AppConfig.name;
      // Evita menú contextual en el lienzo de juego para experiencia tipo app nativa
      const canvas = document.getElementById("gameCanvas");
      if (canvas) {
        canvas.addEventListener("contextmenu", (e) => e.preventDefault());
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => window.NeonBlurApp.init());
  } else {
    window.NeonBlurApp.init();
  }
})();
