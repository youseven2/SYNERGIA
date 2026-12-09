"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CoachCarnetProfile } from "@/lib/synergia-store";
import { FELIX_SIGNATURE_PNG } from "@/lib/pdf-signatures";
import { useI18n } from "@/components/I18nContext";

function CoachCarnetPattern({ variant }: { variant: "front" | "back" }) {
  const gradId = `synergia-coach-grad-${variant}`;
  const waveGradId = `synergia-coach-wave-${variant}`;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 285 440"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7E3D97" stopOpacity="0.18" />
          <stop offset="50%" stopColor="#3F7A9D" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#00B7A4" stopOpacity="0.20" />
        </linearGradient>
        <linearGradient id={waveGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#7E3D97" stopOpacity="0.30" />
          <stop offset="50%" stopColor="#5C6B9E" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#00B7A4" stopOpacity="0.32" />
        </linearGradient>
      </defs>
      <rect width="285" height="440" fill={`url(#${gradId})`} />
      <path
        d="M0 95 C 75 65, 195 130, 285 88 L 285 0 L 0 0 Z"
        fill={`url(#${waveGradId})`}
        opacity="0.45"
      />
      <path
        d="M0 360 C 85 322, 195 392, 285 344 L 285 440 L 0 440 Z"
        fill={`url(#${waveGradId})`}
        opacity="0.55"
      />
    </svg>
  );
}

export function CoachCarnet({ coach }: { coach: CoachCarnetProfile }) {
  const { t } = useI18n();
  const [qrUrl, setQrUrl] = useState<string>("");

  useEffect(() => {
    const payload = `SYNERGIA:COACH:${coach.coachCode}`;
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: { dark: "#070B14", light: "#FFFFFF" },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [coach.coachCode]);

  const formattedName = (coach.fullName || "").trim().toUpperCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-white">
            {t("Vista Previa · Carnet Oficial de Entrenador", "Preview · Official Coach ID Card")}
          </h3>
          <p className="text-xs text-slate-400">
            {t("Anverso y reverso listos para impresión física.", "Front & back ready for physical printing.")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-xl bg-[#00B7A4] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#4CE4D4] cursor-pointer"
        >
          🖨️ {t("Imprimir Carnet", "Print ID Card")}
        </button>
      </div>

      <div className="flex flex-wrap items-start justify-center gap-6">
        {/* ANVERSO */}
        <div className="relative h-[440px] w-[285px] overflow-hidden rounded-[22px] border border-slate-300 bg-white text-slate-900 shadow-2xl flex flex-col justify-between">
          <CoachCarnetPattern variant="front" />

          {/* Header */}
          <div className="relative z-10 bg-[#070B14] px-4 py-3 text-center">
            <p className="text-xs font-black tracking-[0.22em] text-[#4CE4D4]">
              SYNERGIA ALL STARS
            </p>
            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-purple-300 mt-0.5">
              {t("CUERPO TÉCNICO · ENTRENADOR", "COACHING STAFF · COACH")}
            </p>
          </div>

          {/* Foto + Nombre + Rol */}
          <div className="relative z-10 flex flex-col items-center px-4 text-center space-y-2">
            <div className="h-28 w-24 overflow-hidden rounded-xl border-2 border-[#7E3D97] bg-slate-100 shadow-md flex items-center justify-center">
              {coach.photoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coach.photoDataUrl}
                  alt={formattedName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-[10px] font-bold text-slate-400 px-2">
                  {t("SIN FOTO", "NO PHOTO")}
                </span>
              )}
            </div>

            <div>
              <p className="text-sm font-black leading-tight text-slate-900">
                {formattedName || "NOMBRE ENTRENADOR"}
              </p>
              <span className="mt-1 inline-block rounded-full bg-[#7E3D97] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                {coach.roleTitle || "ENTRENADOR"}
              </span>
            </div>

            <div className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-left text-[10px] space-y-0.5">
              <p>
                <strong className="text-slate-500">ID:</strong>{" "}
                <span className="font-mono font-bold text-slate-900">{coach.coachCode}</span>
              </p>
              <p>
                <strong className="text-slate-500">C.I:</strong>{" "}
                <span className="font-semibold text-slate-900">{coach.documentId || "N/A"}</span>
              </p>
              <p className="truncate">
                <strong className="text-slate-500">{t("Esp.:", "Spec.:")}</strong>{" "}
                <span className="font-semibold text-slate-900">{coach.specialty || "Porrismo"}</span>
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className="relative z-10 bg-[#00B7A4] px-4 py-2 text-center">
            <p className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-950">
              STAFF AUTORIZADO · TEMPORADA 2026
            </p>
          </div>
        </div>

        {/* REVERSO */}
        <div className="relative h-[440px] w-[285px] overflow-hidden rounded-[22px] border border-slate-300 bg-white text-slate-900 shadow-2xl flex flex-col justify-between">
          <CoachCarnetPattern variant="back" />

          <div className="relative z-10 bg-[#070B14] px-4 py-3 text-center">
            <p className="text-[10px] font-black tracking-[0.2em] text-[#4CE4D4]">
              CREDENCIAL OFICIAL DE STAFF
            </p>
          </div>

          <div className="relative z-10 flex flex-col items-center px-5 text-center space-y-3">
            {qrUrl && (
              <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrUrl} alt="QR Entrenador" className="h-32 w-32" />
              </div>
            )}

            <div className="w-full rounded-xl border border-slate-200 bg-white/90 p-3 text-left text-[10px] space-y-1">
              <p>
                <strong className="text-slate-500">{t("Usuario:", "Username:")}</strong>{" "}
                <span className="font-mono font-bold text-slate-900">@{coach.username}</span>
              </p>
              <p>
                <strong className="text-slate-500">{t("Tipo de Sangre:", "Blood Type:")}</strong>{" "}
                <span className="font-bold text-rose-700">{coach.bloodType || "N/A"}</span>
              </p>
              <p>
                <strong className="text-slate-500">{t("Teléfono:", "Phone:")}</strong>{" "}
                <span className="font-semibold text-slate-900">{coach.phone || "N/A"}</span>
              </p>
            </div>

            <p className="text-[9px] leading-snug text-slate-600">
              Este carnet es personal e intransferible y acredita al portador como miembro del cuerpo técnico de SYNERGIA ALL STARS.
            </p>

            <div className="mx-auto w-52 pt-0.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={FELIX_SIGNATURE_PNG}
                alt="Firma Félix Orta"
                className="relative z-10 mx-auto -mb-2.5 h-14 w-auto object-contain"
              />
              <div className="border-t border-slate-400 pt-0.5">
                <p className="text-[8.5px] font-extrabold uppercase tracking-wider text-slate-900">
                  Félix Orta · Subdirector
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 bg-[#7E3D97] px-4 py-2 text-center">
            <p className="text-[9px] font-bold text-white">
              Caracas, Venezuela · @synergiaallstars
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
