"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/I18nContext";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "synergia_pwa_prompt_dismissed_until";
const DISMISS_DURATION_MS = 12 * 60 * 60 * 1000; // 12 horas

export function PwaManager() {
  const { t } = useI18n();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [isIOS, setIsIOS] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const nav = window.navigator as Navigator & { standalone?: boolean };
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      nav.standalone === true;

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice =
      /iphone|ipad|ipod/.test(ua) &&
      !(window as unknown as { MSStream?: unknown }).MSStream;

    const dismissedUntilRaw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    const dismissedUntil = dismissedUntilRaw ? Number(dismissedUntilRaw) : 0;
    const isDismissed = Number.isFinite(dismissedUntil) && Date.now() < dismissedUntil;

    const raf = requestAnimationFrame(() => {
      setIsStandalone(standalone);
      setIsIOS(iosDevice);
    });

    let iosTimer: number | undefined;
    if (!standalone && iosDevice && !isDismissed) {
      iosTimer = window.setTimeout(() => setShowBanner(true), 2200);
    }

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);
      if (!standalone && !isDismissed) {
        setShowBanner(true);
      }
    }

    function handleAppInstalled() {
      setIsStandalone(true);
      setShowBanner(false);
      setShowIosGuide(false);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      cancelAnimationFrame(raf);
      if (iosTimer !== undefined) window.clearTimeout(iosTimer);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Registro y actualización automática del Service Worker para mantener la app siempre al día
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let registration: ServiceWorkerRegistration | null = null;
    let refreshing = false;

    const handleControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      setUpdateAvailable(true);
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
        reg.update().catch(() => {});

        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              newWorker.postMessage({ type: "SKIP_WAITING" });
              setUpdateAvailable(true);
            }
          });
        });
      })
      .catch(() => {});

    const checkForUpdates = () => {
      if (registration) {
        registration.update().catch(() => {});
      }
    };

    const intervalId = window.setInterval(checkForUpdates, 5 * 60 * 1000);
    window.addEventListener("focus", checkForUpdates);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", checkForUpdates);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
    };
  }, []);

  async function handleInstallClick() {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setShowBanner(false);
          setDeferredPrompt(null);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (isIOS) {
      setShowIosGuide(true);
      return;
    }

    setShowIosGuide(true);
  }

  function handleDismiss() {
    setShowBanner(false);
    setShowIosGuide(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        DISMISS_STORAGE_KEY,
        String(Date.now() + DISMISS_DURATION_MS)
      );
    }
  }

  return (
    <>
      {/* Notificación de nueva versión disponible (siempre actualizada sin pérdida de datos) */}
      {updateAvailable && (
        <div className="fixed top-4 right-4 z-[90] max-w-sm rounded-2xl border border-emerald-400/50 bg-[#0D1322]/95 p-3.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-sm">
              🔄
            </span>
            <div className="flex-1 text-xs">
              <p className="font-extrabold text-emerald-300">
                {t("Actualización lista", "Update ready")}
              </p>
              <p className="mt-0.5 text-slate-300">
                {t(
                  "Hay una nueva versión de SYNERGIA disponible. Tus datos están seguros.",
                  "A new version of SYNERGIA is ready. Your data is safe."
                )}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {t("Actualizar ahora", "Update now")}
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateAvailable(false)}
                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  {t("Después", "Later")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Aviso de instalación PWA para Administrador, Entrenador, Atleta o Representante */}
      {!isStandalone && showBanner && (
        <div className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-[85] rounded-2xl border border-cyan-400/40 bg-[#0D1322]/95 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-start gap-3">
            <Image
              src="/pwa-192.png"
              alt="SYNERGIA App"
              width={44}
              height={44}
              unoptimized
              className="h-11 w-11 shrink-0 rounded-xl border border-white/15 object-cover"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-extrabold text-white">
                  {t(
                    "¿Instalar aplicación SYNERGIA en tu dispositivo?",
                    "Install SYNERGIA app on your device?"
                  )}
                </p>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Cerrar"
                  className="text-slate-400 hover:text-white text-xs px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                {t(
                  "Accede más rápido desde tu computadora o celular como app instalada, siempre actualizada y sin perder tus datos.",
                  "Access faster from your computer or mobile phone as an installed app, always up to date with zero data loss."
                )}
              </p>

              {showIosGuide && (
                <div className="mt-2.5 rounded-xl border border-white/10 bg-[#070B14] p-2.5 text-[11px] text-slate-200 space-y-1">
                  {isIOS ? (
                    <>
                      <p className="font-bold text-cyan-300">
                        {t("Pasos en iPhone / iPad (Safari):", "Steps on iPhone / iPad (Safari):")}
                      </p>
                      <p>
                        1. {t("Toca el botón Compartir (⬆️) en la barra inferior.", "Tap Share (⬆️) in the bottom bar.")}
                      </p>
                      <p>
                        2. {t("Selecciona \"Agregar a pantalla de inicio\".", "Select \"Add to Home Screen\".")}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-cyan-300">
                        {t("Cómo instalar desde tu navegador:", "How to install from your browser:")}
                      </p>
                      <p>
                        {t(
                          "Haz clic en el ícono de instalar (⊕) en la barra de direcciones o abre el menú (⋮) → \"Instalar SYNERGIA ALL STARS\".",
                          "Click the install icon (⊕) in the address bar or open browser menu (⋮) → \"Install SYNERGIA ALL STARS\"."
                        )}
                      </p>
                    </>
                  )}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {installing
                    ? t("Instalando...", "Installing...")
                    : t("📲 Instalar App", "📲 Install App")}
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  {t("Ahora no", "Not now")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Botón discreto si fue descartado pero el navegador permite instalar */}
      {!isStandalone && !showBanner && (deferredPrompt || isIOS) && (
        <button
          type="button"
          onClick={() => setShowBanner(true)}
          className="fixed bottom-4 left-4 z-[80] flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-[#0D1322]/90 px-3 py-1.5 text-[11px] font-bold text-cyan-200 shadow-lg backdrop-blur-md hover:border-cyan-300 hover:bg-[#131C31] cursor-pointer"
          title={t("Instalar aplicación SYNERGIA", "Install SYNERGIA app")}
        >
          <span>📲</span>
          <span>{t("Instalar App", "Install App")}</span>
        </button>
      )}
    </>
  );
}
