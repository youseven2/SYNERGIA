"use client";

import { useEffect, useRef, useState } from "react";
import {
  YearEndPhoto,
  loadSynergiaState,
  syncSynergiaStateFromServer,
} from "@/lib/synergia-store";
import { useI18n } from "@/components/I18nContext";

const DEFAULT_YEAR_END_PHOTOS: YearEndPhoto[] = Array.from(
  { length: 61 },
  (_, idx) => ({
    id: `default-cierre-2026-${idx + 1}`,
    imageDataUrl: `/cierre-2026/cierre-${idx + 1}.jpg`,
    caption: `Cierre de Año 2026 · Momento #${idx + 1}`,
    createdAt: "2026-12-20T00:00:00.000Z",
  })
);

export function YearEnd2026Gallery() {
  const { t } = useI18n();
  const [photos, setPhotos] = useState<YearEndPhoto[]>(DEFAULT_YEAR_END_PHOTOS);
  const [modalOpen, setModalOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isIPhone, setIsIPhone] = useState(false);

  // Movimiento lento por la pantalla + soporte de arrastre
  const [btnPos, setBtnPos] = useState<{ x: number; y: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const velocityRef = useRef({ vx: 0.42, vy: -0.28 });
  const pausedRef = useRef(false);
  const dragRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (typeof window !== "undefined") {
        const ua = window.navigator.userAgent;
        setIsIPhone(/iPhone|iPod/i.test(ua));
      }
      const local = loadSynergiaState();
      setPhotos([...(local.yearEndPhotos ?? []), ...DEFAULT_YEAR_END_PHOTOS]);
      syncSynergiaStateFromServer()
        .then((synced) => {
          setPhotos([...(synced.yearEndPhotos ?? []), ...DEFAULT_YEAR_END_PHOTOS]);
        })
        .catch(() => {});
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    syncSynergiaStateFromServer(true)
      .then((synced) => {
        setPhotos([...(synced.yearEndPhotos ?? []), ...DEFAULT_YEAR_END_PHOTOS]);
      })
      .catch(() => {});
  }, [modalOpen]);

  // Animación de movimiento lento del botón flotante por la pantalla (estático en iPhone)
  useEffect(() => {
    if (typeof window === "undefined" || isIPhone) return;
    const initRaf = requestAnimationFrame(() => {
      const btnW = btnRef.current?.offsetWidth ?? 190;
      const btnH = btnRef.current?.offsetHeight ?? 44;
      setBtnPos({
        x: Math.max(16, window.innerWidth - btnW - 24),
        y: Math.max(80, window.innerHeight - btnH - 24),
      });
    });

    let animId = 0;
    const step = () => {
      if (!pausedRef.current && !dragRef.current.dragging && !modalOpen) {
        setBtnPos((prev) => {
          if (!prev) return prev;
          const btnW = btnRef.current?.offsetWidth ?? 190;
          const btnH = btnRef.current?.offsetHeight ?? 44;
          const minX = 12;
          const minY = 76;
          const maxX = Math.max(minX, window.innerWidth - btnW - 12);
          const maxY = Math.max(minY, window.innerHeight - btnH - 12);

          let nextX = prev.x + velocityRef.current.vx;
          let nextY = prev.y + velocityRef.current.vy;

          if (nextX <= minX) {
            nextX = minX;
            velocityRef.current.vx = Math.abs(velocityRef.current.vx);
          } else if (nextX >= maxX) {
            nextX = maxX;
            velocityRef.current.vx = -Math.abs(velocityRef.current.vx);
          }

          if (nextY <= minY) {
            nextY = minY;
            velocityRef.current.vy = Math.abs(velocityRef.current.vy);
          } else if (nextY >= maxY) {
            nextY = maxY;
            velocityRef.current.vy = -Math.abs(velocityRef.current.vy);
          }

          return { x: nextX, y: nextY };
        });
      }
      animId = requestAnimationFrame(step);
    };
    animId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(initRaf);
      cancelAnimationFrame(animId);
    };
  }, [modalOpen, isIPhone]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
      } else if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null || photos.length === 0 ? null : (prev + 1) % photos.length
        );
      } else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null || photos.length === 0
            ? null
            : (prev - 1 + photos.length) % photos.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, photos.length]);

  const activePhoto =
    lightboxIndex !== null && photos[lightboxIndex] ? photos[lightboxIndex] : null;

  return (
    <>
      {/* Módulo llamativo en la página principal */}
      <section className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6">
        <div className="relative overflow-hidden rounded-3xl border border-amber-400/40 bg-gradient-to-r from-[#381B4C] via-[#0D1322] to-[#064E46] p-6 sm:p-8 shadow-2xl">
          <div className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-amber-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-12 -left-12 h-44 w-44 rounded-full bg-[#00B7A4]/20 blur-3xl" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/45 bg-amber-400/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                <span className="animate-bounce">🎉</span>
                {t("Evento Especial · Galería Oficial", "Special Event · Official Gallery")}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {t(
                  "Cierre de Año 2026 de Synergia",
                  "Synergia Year-End Closing 2026"
                )}{" "}
                <span className="inline-block animate-pulse">✨</span>
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                {t(
                  "¡Revive la magia, las rutinas, la alegría y los mejores recuerdos de nuestro gran evento de Cierre de Año 2026! Explora todas las fotos para padres y atletas.",
                  "Relive the magic, routines, joy, and best memories from our 2026 Year-End Closing event! Browse all photos for parents and athletes."
                )}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="group inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-[#00B7A4] px-6 py-3.5 text-sm font-black text-slate-950 shadow-xl shadow-amber-500/25 hover:scale-[1.03] transition-transform cursor-pointer"
              >
                <span>📸</span>
                <span>
                  {t("Abrir Galería del Evento", "Open Event Gallery")}
                </span>
                {photos.length > 0 && (
                  <span className="rounded-full bg-slate-950/20 px-2 py-0.5 text-xs font-black">
                    {photos.length}
                  </span>
                )}
              </button>
              <span className="text-[11px] font-semibold text-amber-200/90 text-center md:text-right">
                {photos.length > 0
                  ? t(
                      `${photos.length} foto(s) disponible(s) para ver y descargar`,
                      `${photos.length} photo(s) available to view and download`
                    )
                  : t(
                      "¡Muy pronto estarán aquí las fotos del evento!",
                      "Event photos coming very soon!"
                    )}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Botón flotante: estático y visible en iPhone; con movimiento lento y arrastrable en otros dispositivos */}
      <button
        ref={btnRef}
        type="button"
        onMouseEnter={() => {
          if (!isIPhone) pausedRef.current = true;
        }}
        onMouseLeave={() => {
          if (!isIPhone) pausedRef.current = false;
        }}
        onPointerDown={(e) => {
          if (isIPhone || !btnPos) return;
          dragRef.current = {
            dragging: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            origX: btnPos.x,
            origY: btnPos.y,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (isIPhone || !dragRef.current.dragging) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            dragRef.current.moved = true;
          }
          const btnW = btnRef.current?.offsetWidth ?? 190;
          const btnH = btnRef.current?.offsetHeight ?? 44;
          const maxX = Math.max(12, window.innerWidth - btnW - 12);
          const maxY = Math.max(76, window.innerHeight - btnH - 12);
          setBtnPos({
            x: Math.min(maxX, Math.max(12, dragRef.current.origX + dx)),
            y: Math.min(maxY, Math.max(76, dragRef.current.origY + dy)),
          });
        }}
        onPointerUp={(e) => {
          if (isIPhone) return;
          if (!dragRef.current.dragging) return;
          const wasMoved = dragRef.current.moved;
          dragRef.current.dragging = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          if (!wasMoved) {
            setModalOpen(true);
          }
        }}
        onClick={() => {
          if (isIPhone || !dragRef.current.moved) {
            setModalOpen(true);
          }
        }}
        style={
          !isIPhone && btnPos
            ? {
                left: 0,
                top: 0,
                transform: `translate3d(${btnPos.x}px, ${btnPos.y}px, 0)`,
              }
            : undefined
        }
        className={`fixed z-40 inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-gradient-to-r from-[#7E3D97] via-[#008C7E] to-amber-500 px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-black text-white shadow-2xl shadow-purple-900/50 select-none ${
          isIPhone
            ? "bottom-4 left-4 cursor-pointer"
            : `hover:scale-105 transition-transform cursor-grab active:cursor-grabbing touch-none ${
                btnPos ? "" : "bottom-5 right-5"
              }`
        }`}
      >
        <span className={isIPhone ? "" : "animate-bounce"}>🎉</span>
        <span>{t("Cierre de Año 2026", "Year-End 2026")}</span>
        {photos.length > 0 && (
          <span className="rounded-full bg-black/35 px-2 py-0.5 text-[11px] font-extrabold text-amber-200">
            {photos.length}
          </span>
        )}
      </button>

      {/* Ventana Flotante: Galería Cierre de Año 2026 */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-amber-400/40 bg-[#0B1120] shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#381B4C] via-[#0D1322] to-[#064E46] px-5 py-4 sm:px-6">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                  <span>✨</span> SYNERGIA ALL STARS <span>🎉</span>
                </div>
                <h3 className="mt-1 text-lg sm:text-2xl font-black text-white">
                  {t("Cierre de Año 2026 · Galería de Fotos", "Year-End Closing 2026 · Photo Gallery")}
                </h3>
                <p className="text-xs text-slate-300">
                  {t(
                    "Haz clic en cualquier foto para verla en tamaño completo o descargarla.",
                    "Click any photo to view full size or download."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-bold text-white hover:bg-white/20 cursor-pointer"
                aria-label={t("Cerrar", "Close")}
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {photos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
                  <span className="text-5xl">📸</span>
                  <p className="text-base font-bold text-white">
                    {t(
                      "¡Aún no se han publicado fotos del Cierre de Año 2026!",
                      "No photos have been published for Year-End 2026 yet!"
                    )}
                  </p>
                  <p className="max-w-md text-xs text-slate-400">
                    {t(
                      "Los administradores y entrenadores pueden subir las fotos desde el módulo de Eventos en el Sistema para que todos los padres y atletas las disfruten aquí.",
                      "Administrators and coaches can upload photos from the Events module in the System so all parents and athletes can enjoy them here."
                    )}
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                  {photos.map((photo, idx) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#070B14] text-left shadow-lg transition-all hover:scale-[1.02] hover:border-amber-400/50 cursor-pointer"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.imageDataUrl}
                          alt={photo.caption || `Cierre de Año 2026 #${idx + 1}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-200 truncate">
                          {photo.caption || t(`Recuerdo #${idx + 1}`, `Memory #${idx + 1}`)}
                        </p>
                        <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                          {t("Ver", "View")}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox para foto ampliada */}
      {activePhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 p-4 backdrop-blur-md"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl rounded-2xl border border-white/15 bg-[#070B14] p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-300">
                {lightboxIndex + 1} / {photos.length}
                {activePhoto.caption ? ` · ${activePhoto.caption}` : ""}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={activePhoto.imageDataUrl}
                  download={`Synergia_Cierre_2026_${lightboxIndex + 1}.jpg`}
                  className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  {t("Descargar", "Download")}
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center bg-black rounded-xl overflow-hidden max-h-[72vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.imageDataUrl}
                alt={activePhoto.caption || "Cierre de Año 2026"}
                className="max-h-[70vh] w-auto object-contain"
              />

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + photos.length) % photos.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/85 cursor-pointer"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % photos.length)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/85 cursor-pointer"
                  >
                    ›
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
