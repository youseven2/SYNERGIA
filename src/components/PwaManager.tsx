"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/I18nContext";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const SEEN_STORAGE_KEY = "synergia_pwa_prompt_seen_v1";

export function PwaManager() {
  const { t } = useI18n();
  const pathname = usePathname();
  const isSystemRoute = pathname?.startsWith("/sistema") ?? false;
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [isIOS, setIsIOS] = useState(false);
  const [hasSeenPrompt, setHasSeenPrompt] = useState(true);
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

    const alreadySeen = window.localStorage.getItem(SEEN_STORAGE_KEY) === "1";

    const raf = requestAnimationFrame(() => {
      setIsStandalone(standalone);
      setIsIOS(iosDevice);
      setHasSeenPrompt(alreadySeen);
    });

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);
    }

    function handleAppInstalled() {
      window.localStorage.setItem(SEEN_STORAGE_KEY, "1");
      setIsStandalone(true);
      setHasSeenPrompt(true);
      setShowBanner(false);
      setShowIosGuide(false);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Mostrar el aviso únicamente dentro del sistema (/sistema) y una sola vez por dispositivo
  useEffect(() => {
    if (!isSystemRoute || isStandalone || hasSeenPrompt) {
      const raf = requestAnimationFrame(() => setShowBanner(false));
      return () => cancelAnimationFrame(raf);
    }
    if (!deferredPrompt && !isIOS) return;

    const timer = window.setTimeout(() => {
      setShowBanner(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isSystemRoute, isStandalone, hasSeenPrompt, deferredPrompt, isIOS]);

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
        await deferredPrompt.userChoice;
        if (typeof window !== "undefined") {
          window.localStorage.setItem(SEEN_STORAGE_KEY, "1");
        }
        setHasSeenPrompt(true);
        setShowBanner(false);
        setDeferredPrompt(null);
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
    setHasSeenPrompt(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SEEN_STORAGE_KEY, "1");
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

      {/* Aviso de instalación PWA únicamente al iniciar el sistema (/sistema) y una sola vez por dispositivo */}
      {isSystemRoute && !isStandalone && !hasSeenPrompt && showBanner && (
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

    </>
  );
}
