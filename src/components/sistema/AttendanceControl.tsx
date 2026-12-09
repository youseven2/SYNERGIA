"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AttendanceRecord,
  AthleteProfile,
  CHEER_CATEGORIES,
  SynergiaState,
  createRecordId,
  getAthletePaymentStatus,
  getCurrentMonthKey,
  getGroupFees,
  loadSynergiaState,
  saveSynergiaState,
} from "@/lib/synergia-store";
import { generateAttendanceReportPdf } from "@/lib/pdf-report";
import { useI18n } from "@/components/I18nContext";

interface AttendanceControlProps {
  state: SynergiaState;
  onStateChange: (next: SynergiaState) => void;
  recordedBy: string;
  restrictedAthlete?: AthleteProfile;
  allowedGroups?: string[] | null;
}

export function AttendanceControl({
  state,
  onStateChange,
  recordedBy,
  restrictedAthlete,
  allowedGroups,
}: AttendanceControlProps) {
  const { t } = useI18n();
  const todayKey = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  })();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [rollGroupFilter, setRollGroupFilter] = useState<string>("TODAS");
  const [rollSearch, setRollSearch] = useState("");
  const [reportCategory, setReportCategory] = useState<string>("TODAS");
  const [reportMonth, setReportMonth] = useState(getCurrentMonthKey());
  const [reportDate, setReportDate] = useState("");
  const [reportSearch, setReportSearch] = useState("");

  const [manualId, setManualId] = useState(
    restrictedAthlete?.athleteId ?? ""
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "rejected";
    title: string;
    detail: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const validateAndRecord = useCallback(
    (rawCode: string, method: "qr" | "manual") => {
      const normalize = (val: string) =>
        val
          .trim()
          .replace(/^SYNERGIA:\s*/i, "")
          .replace(/\s+/g, "")
          .toUpperCase();

      const cleaned = normalize(rawCode);
      if (!cleaned) return;

      // Sincronizar siempre con el estado más reciente guardado en localStorage
      const freshState = loadSynergiaState();

      const targetAthlete =
        freshState.athletes.find((a) => {
          const athId = normalize(a.athleteId);
          const docId = normalize(a.documentId || "");
          const user = normalize(a.username || "");
          const appId = normalize(a.applicationId || "");
          return (
            athId === cleaned ||
            (docId && docId === cleaned) ||
            (user && user === cleaned) ||
            (appId && appId === cleaned) ||
            cleaned.includes(athId)
          );
        }) ??
        (method === "manual" && cleaned.length >= 3
          ? freshState.athletes.find((a) =>
              normalize(a.fullName).includes(cleaned)
            )
          : undefined);

      if (!targetAthlete) {
        // Sincronizar también con aspirantes inscritos desde INSCRIBETE
        const targetApp = freshState.applications.find((app) => {
          const code = normalize(app.trackingCode || "");
          const docId = normalize(app.documentId || "");
          const appId = normalize(app.id || "");
          return (
            (code && code === cleaned) ||
            (docId && docId === cleaned) ||
            (appId && appId === cleaned)
          );
        });

        if (targetApp) {
          const now = new Date();
          const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
          const record: AttendanceRecord = {
            id: createRecordId("att"),
            athleteId: targetApp.trackingCode,
            athleteName: targetApp.fullName,
            category: targetApp.assignedCategory || t("Aspirante Inscrito", "Registered Applicant"),
            timestamp: now.toISOString(),
            dateKey,
            method,
            recordedBy,
          };
          const nextState: SynergiaState = {
            ...freshState,
            attendanceRecords: [record, ...freshState.attendanceRecords],
          };
          saveSynergiaState(nextState);
          onStateChange(nextState);
          setFeedback({
            type: "success",
            title: t(
              "ASISTENCIA VALIDADA (ASPIRANTE INSCRITO)",
              "ATTENDANCE VALIDATED (REGISTERED APPLICANT)"
            ),
            detail: t(
              `${targetApp.fullName} (${targetApp.trackingCode}) · ${record.category} — Registrado en práctica.`,
              `${targetApp.fullName} (${targetApp.trackingCode}) · ${record.category} — Checked in for practice.`
            ),
          });
          return;
        }

        setFeedback({
          type: "rejected",
          title: t("Carnet no encontrado", "ID Card not found"),
          detail: t(
            `No existe ningún atleta o aspirante registrado con el ID "${cleaned}".`,
            `No registered athlete or applicant found with ID "${cleaned}".`
          ),
        });
        return;
      }

      const payStatus = getAthletePaymentStatus(freshState, targetAthlete);

      if (payStatus.isSuspended) {
        setFeedback({
          type: "rejected",
          title: t(
            "ASISTENCIA RECHAZADA · ATLETA SUSPENDIDO",
            "ATTENDANCE REJECTED · ATHLETE SUSPENDED"
          ),
          detail: t(
            `${targetAthlete.fullName} (${targetAthlete.athleteId}) presenta 3 meses consecutivos sin cancelar hasta ${payStatus.currentMonth}. Queda suspendido de sus prácticas hasta pagar la totalidad de su mora.`,
            `${targetAthlete.fullName} (${targetAthlete.athleteId}) has 3 consecutive unpaid months up to ${payStatus.currentMonth}. Suspended from practice until full overdue balance is paid.`
          ),
        });
        return;
      }

      if (payStatus.isOverdue) {
        setFeedback({
          type: "rejected",
          title: t(
            "ASISTENCIA RECHAZADA · PAGOS PENDIENTES",
            "ATTENDANCE REJECTED · PENDING PAYMENTS"
          ),
          detail: t(
            `${targetAthlete.fullName} (${targetAthlete.athleteId}) tiene pago pendiente correspondiente al mes ${payStatus.currentMonth} (límite día 15). El sistema no puede validar su asistencia hasta regularizar su pago.`,
            `${targetAthlete.fullName} (${targetAthlete.athleteId}) has a pending payment for ${payStatus.currentMonth} (due 15th). Attendance cannot be validated until payment is settled.`
          ),
        });
        return;
      }

      const now = new Date();
      const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

      const alreadyToday = freshState.attendanceRecords.some(
        (r) => r.athleteId === targetAthlete.athleteId && r.dateKey === dateKey
      );

      if (alreadyToday) {
        setFeedback({
          type: "success",
          title: t("ASISTENCIA YA REGISTRADA HOY", "ATTENDANCE ALREADY RECORDED TODAY"),
          detail: t(
            `${targetAthlete.fullName} (${targetAthlete.athleteId}) · ${targetAthlete.category} — Ya cuenta con asistencia hoy (${dateKey}).`,
            `${targetAthlete.fullName} (${targetAthlete.athleteId}) · ${targetAthlete.category} — Already checked in today (${dateKey}).`
          ),
        });
        return;
      }

      const record: AttendanceRecord = {
        id: createRecordId("att"),
        athleteId: targetAthlete.athleteId,
        athleteName: targetAthlete.fullName,
        category: targetAthlete.category,
        timestamp: now.toISOString(),
        dateKey,
        method,
        recordedBy,
      };

      const nextState: SynergiaState = {
        ...freshState,
        attendanceRecords: [record, ...freshState.attendanceRecords],
      };
      saveSynergiaState(nextState);
      onStateChange(nextState);

      setFeedback({
        type: "success",
        title: payStatus.hasPartialAbono
          ? t(
              "ASISTENCIA VALIDADA (CON ABONO PARCIAL)",
              "ATTENDANCE VALIDATED (PARTIAL INSTALLMENT)"
            )
          : t("ASISTENCIA VALIDADA", "ATTENDANCE VALIDATED"),
        detail: payStatus.hasPartialAbono
          ? t(
              `${targetAthlete.fullName} (${targetAthlete.athleteId}) · ${targetAthlete.category} — Abonado: $${payStatus.paidAmountCurrentMonth.toFixed(2)} / $${getGroupFees(freshState, targetAthlete.category).monthlyFee.toFixed(2)} (Resta $${payStatus.remainingCurrentMonth.toFixed(2)} por completar).`,
              `${targetAthlete.fullName} (${targetAthlete.athleteId}) · ${targetAthlete.category} — Partial payment: $${payStatus.paidAmountCurrentMonth.toFixed(2)} / $${getGroupFees(freshState, targetAthlete.category).monthlyFee.toFixed(2)} ($${payStatus.remainingCurrentMonth.toFixed(2)} remaining).`
            )
          : t(
              `${targetAthlete.fullName} (${targetAthlete.athleteId}) · ${targetAthlete.category} — Solvente al día.`,
              `${targetAthlete.fullName} (${targetAthlete.athleteId}) · ${targetAthlete.category} — Account up to date.`
            ),
      });
    },
    [onStateChange, recordedBy, t]
  );

  async function startCameraScanner() {
    setCameraError(null);
    setFeedback(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        t(
          "Tu navegador o dispositivo no permite acceso a la cámara. Usa el ingreso manual del ID.",
          "Your browser or device does not allow camera access. Use manual ID entry."
        )
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        scanFrame();
      });
    } catch {
      setCameraError(
        t(
          "No se pudo abrir la cámara. Verifica los permisos del navegador.",
          "Could not open camera. Please check browser permissions."
        )
      );
    }
  }

  function scanFrame() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: "attemptBoth",
        });
        if (code && code.data) {
          stopCamera();
          validateAndRecord(code.data, "qr");
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    validateAndRecord(manualId, "manual");
  }

  const scopedAthletes = useMemo(
    () =>
      allowedGroups
        ? state.athletes.filter((a) => allowedGroups.includes(a.category))
        : state.athletes,
    [allowedGroups, state.athletes]
  );

  const visibleRecords = restrictedAthlete
    ? state.attendanceRecords.filter(
        (r) => r.athleteId === restrictedAthlete.athleteId
      )
    : allowedGroups
    ? state.attendanceRecords.filter((r) => allowedGroups.includes(r.category))
    : state.attendanceRecords;

  const allCategories = useMemo(() => {
    const extras = scopedAthletes
      .map((a) => a.category)
      .filter((cat) => !CHEER_CATEGORIES.includes(cat as (typeof CHEER_CATEGORIES)[number]));
    const combined = [...CHEER_CATEGORIES, ...Array.from(new Set(extras))];
    return allowedGroups
      ? combined.filter((cat) => allowedGroups.includes(cat))
      : combined;
  }, [allowedGroups, scopedAthletes]);

  const attendedRecordsOnDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of state.attendanceRecords) {
      if (rec.dateKey === selectedDate && !map.has(rec.athleteId)) {
        map.set(rec.athleteId, rec);
      }
    }
    return map;
  }, [state.attendanceRecords, selectedDate]);

  const dailyGroupStats = useMemo(() => {
    return allCategories
      .map((cat) => {
        const groupAthletes = state.athletes.filter((a) => a.category === cat);
        const presentCount = groupAthletes.filter((a) =>
          attendedRecordsOnDate.has(a.athleteId)
        ).length;
        const totalAthletes = groupAthletes.length;
        const absentCount = Math.max(0, totalAthletes - presentCount);
        return {
          category: cat,
          totalAthletes,
          presentCount,
          absentCount,
        };
      })
      .filter((g) => g.totalAthletes > 0);
  }, [allCategories, state.athletes, attendedRecordsOnDate]);

  const dailyTotals = useMemo(() => {
    const total = state.athletes.length;
    const present = state.athletes.filter((a) =>
      attendedRecordsOnDate.has(a.athleteId)
    ).length;
    return {
      total,
      present,
      absent: Math.max(0, total - present),
    };
  }, [state.athletes, attendedRecordsOnDate]);

  const rollCallGroups = useMemo(() => {
    const q = rollSearch.trim().toLowerCase();
    return allCategories
      .filter((cat) => rollGroupFilter === "TODAS" || cat === rollGroupFilter)
      .map((cat) => {
        const athletes = scopedAthletes
          .filter((a) => a.category === cat)
          .filter((a) => {
            if (!q) return true;
            return (
              a.fullName.toLowerCase().includes(q) ||
              a.athleteId.toLowerCase().includes(q) ||
              (a.documentId || "").toLowerCase().includes(q)
            );
          });
        return { category: cat, athletes };
      })
      .filter((g) => g.athletes.length > 0);
  }, [allCategories, rollGroupFilter, rollSearch, scopedAthletes]);

  const reportData = useMemo(() => {
    const rq = reportSearch.trim().toLowerCase();
    const targetAthletes = scopedAthletes.filter((a) => {
      const matchesCat =
        reportCategory === "TODAS" || a.category === reportCategory;
      if (!matchesCat) return false;
      if (!rq) return true;
      return (
        a.fullName.toLowerCase().includes(rq) ||
        a.athleteId.toLowerCase().includes(rq) ||
        (a.documentId || "").toLowerCase().includes(rq)
      );
    });

    const sessionDaysSet = new Set<string>();
    if (reportDate) {
      sessionDaysSet.add(reportDate);
    } else {
      for (const rec of state.attendanceRecords) {
        if (!rec.dateKey.startsWith(reportMonth)) continue;
        if (reportCategory !== "TODAS" && rec.category !== reportCategory) continue;
        sessionDaysSet.add(rec.dateKey);
      }
    }
    const totalSessionDays = sessionDaysSet.size;

    const rows = targetAthletes.map((ath) => {
      const attendedDays = new Set<string>();
      for (const rec of state.attendanceRecords) {
        if (rec.athleteId !== ath.athleteId) continue;
        if (sessionDaysSet.has(rec.dateKey)) {
          attendedDays.add(rec.dateKey);
        }
      }
      const presentCount = attendedDays.size;
      const absentCount = Math.max(0, totalSessionDays - presentCount);
      return {
        athleteId: ath.athleteId,
        fullName: ath.fullName,
        category: ath.category,
        presentCount,
        absentCount,
      };
    });

    const totalPresent = rows.reduce((sum, r) => sum + r.presentCount, 0);
    const totalAbsent = rows.reduce((sum, r) => sum + r.absentCount, 0);

    const groupSummary = allCategories
      .filter((cat) => reportCategory === "TODAS" || cat === reportCategory)
      .map((cat) => {
        const groupRows = rows.filter((r) => r.category === cat);
        if (groupRows.length === 0) return null;
        return {
          category: cat,
          totalAthletes: groupRows.length,
          presentCount: groupRows.reduce((s, r) => s + r.presentCount, 0),
          absentCount: groupRows.reduce((s, r) => s + r.absentCount, 0),
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);

    return {
      totalSessionDays,
      rows,
      totalPresent,
      totalAbsent,
      groupSummary,
    };
  }, [scopedAthletes, state.attendanceRecords, reportCategory, reportMonth, reportDate, reportSearch, allCategories]);

  return (
    <div className="space-y-6">
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Panel de Escaneo QR e ID */}
      <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-white">
            {t("Control de Asistencia (QR y Carnet)", "Attendance Control (QR & ID Card)")}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Escanea el código QR del carnet con la cámara o ingresa el ID del atleta. El sistema rechaza automáticamente a atletas morosos o suspendidos.",
              "Scan the ID card QR code with the camera or enter the athlete ID. The system automatically rejects overdue or suspended athletes."
            )}
          </p>
        </div>

        {/* Botón para aperturar cámara y leer QR */}
        <div className="space-y-3">
          {!cameraOpen ? (
            <button
              type="button"
              onClick={startCameraScanner}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7E3D97] py-3 text-sm font-bold text-white shadow-lg shadow-[#7E3D97]/25 hover:bg-[#914BAE] cursor-pointer"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z"
                />
              </svg>
              {t("Abrir Cámara y Leer Código QR", "Open Camera & Scan QR Code")}
            </button>
          ) : (
            <div className="space-y-2 rounded-2xl border border-[#00B7A4]/40 bg-[#070B14] p-3">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-64 rounded-xl object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              <button
                type="button"
                onClick={stopCamera}
                className="w-full rounded-xl border border-rose-500/40 bg-rose-500/15 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
              >
                {t("Cerrar Cámara", "Close Camera")}
              </button>
            </div>
          )}

          {cameraError && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-xs text-amber-200">
              {cameraError}
            </div>
          )}
        </div>

        {/* Ingreso manual del ID del Carnet */}
        <form onSubmit={handleManualSubmit} className="space-y-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-200">
              {t("O ingresa el ID del Carnet manualmente", "Or enter ID Card number manually")}
            </label>
            {!restrictedAthlete && (
              <span className="text-[10px] font-semibold text-emerald-300">
                {state.athletes.length} {t("atletas", "athletes")} · {state.applications.length} {t("inscritos sincronizados", "synced")}
              </span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              list={restrictedAthlete ? undefined : "synced-athlete-ids"}
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder={t("Ej. Nombre del atleta o V-28450123-001", "e.g. Athlete name or V-28450123-001")}
              className="flex-1 rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#00B7A4] focus:outline-none"
            />
            {!restrictedAthlete && (
              <datalist id="synced-athlete-ids">
                {state.athletes.map((a) => (
                  <option key={a.athleteId} value={a.athleteId}>
                    {a.fullName} · {a.category}
                  </option>
                ))}
                {state.applications
                  .filter((app) => app.status !== "formalizado")
                  .map((app) => (
                    <option key={app.id} value={app.trackingCode}>
                      {app.fullName} · {t("Inscrito", "Applicant")}
                    </option>
                  ))}
              </datalist>
            )}
            <button
              type="submit"
              className="rounded-xl bg-[#00B7A4] px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#14CEBA] cursor-pointer shrink-0"
            >
              {t("Validar Asistencia", "Validate Attendance")}
            </button>
          </div>
        </form>

        {/* Resultado de validación */}
        {feedback && (
          <div
            className={`rounded-2xl border p-4 text-xs space-y-1 ${
              feedback.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-100"
                : "border-rose-500/50 bg-rose-500/20 text-rose-100"
            }`}
          >
            <p className="text-sm font-extrabold">{feedback.title}</p>
            <p className="leading-relaxed">{feedback.detail}</p>
          </div>
        )}
      </div>

      {/* Historial / Resumen del Día */}
      <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4">
        {!restrictedAthlete ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {t("Resumen de Asistencia del Día por Grupos", "Daily Attendance Summary by Group")}
                </h2>
                <p className="text-xs text-slate-400">
                  {t("Total de atletas que asistieron y no asistieron", "Total athletes present and absent")}
                </p>
              </div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-[#00B7A4] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-white/10 bg-[#070B14] p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                  {t("Total Atletas", "Total Athletes")}
                </span>
                <span className="text-xl font-black text-white">{dailyTotals.total}</span>
              </div>
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-emerald-300">
                  {t("Asistieron", "Present")}
                </span>
                <span className="text-xl font-black text-emerald-300">{dailyTotals.present}</span>
              </div>
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-rose-300">
                  {t("No Asistieron", "Absent")}
                </span>
                <span className="text-xl font-black text-rose-300">{dailyTotals.absent}</span>
              </div>
            </div>

            {dailyGroupStats.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                {t("No hay atletas registrados en la escuela.", "No athletes registered yet.")}
              </p>
            ) : (
              <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                {dailyGroupStats.map((g) => (
                  <div
                    key={g.category}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14]/80 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-bold text-white truncate max-w-[230px]">
                      {g.category}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-lg bg-white/5 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                        Total: {g.totalAthletes}
                      </span>
                      <span className="rounded-lg bg-emerald-500/20 border border-emerald-500/35 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300">
                        ✓ {g.presentCount}
                      </span>
                      <span className="rounded-lg bg-rose-500/20 border border-rose-500/35 px-2 py-0.5 text-[11px] font-extrabold text-rose-300">
                        ✕ {g.absentCount}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold text-white">
              {t("Asistencias Validadas", "Validated Attendance")} ({visibleRecords.length})
            </h2>

            {visibleRecords.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                {t("No hay asistencias registradas todavía.", "No attendance records yet.")}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {visibleRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#070B14]/80 p-3.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-white">{rec.athleteName}</p>
                      <p className="font-mono text-[11px] text-amber-300">{rec.athleteId}</p>
                      <p className="truncate text-[11px] text-slate-400">{rec.category}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                        {rec.method === "qr" ? "QR" : "ID"}
                      </span>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {rec.dateKey}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>

    {/* LISTA DE LLAMADO POR GRUPOS (ROJO = SIN ASISTENCIA, VERDE = ASISTIÓ) */}
    {!restrictedAthlete && (
      <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              {t("Lista de Llamado por Grupos", "Group Roll-Call List")} ({selectedDate})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {t(
                "Recuadro rojo: aún sin asistencia · Recuadro verde: asistencia validada al escanear QR o ID.",
                "Red box: absent · Green box: attendance validated on QR/ID scan."
              )}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <input
              type="text"
              value={rollSearch}
              onChange={(e) => setRollSearch(e.target.value)}
              placeholder={t("Buscar por nombre, ID o cédula...", "Search by name, ID or doc...")}
              className="rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00B7A4] focus:outline-none"
            />
            <select
              value={rollGroupFilter}
              onChange={(e) => setRollGroupFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2 text-xs font-semibold text-white focus:border-[#00B7A4] focus:outline-none"
            >
              <option value="TODAS">
                {t("Todos los grupos", "All groups")} ({state.athletes.length})
              </option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat} ({state.athletes.filter((a) => a.category === cat).length})
                </option>
              ))}
            </select>
          </div>
        </div>

        {rollCallGroups.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            {t("No hay atletas que coincidan con el filtro.", "No athletes match the current filter.")}
          </p>
        ) : (
          <div className="space-y-6">
            {rollCallGroups.map((group) => {
              const presentInGroup = group.athletes.filter((a) =>
                attendedRecordsOnDate.has(a.athleteId)
              ).length;
              const absentInGroup = group.athletes.length - presentInGroup;
              return (
                <div key={group.category} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <h3 className="text-sm font-extrabold text-white">
                      {group.category}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="rounded-lg bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">
                        {t("Asistieron", "Present")}: {presentInGroup}
                      </span>
                      <span className="rounded-lg bg-rose-500/20 px-2.5 py-0.5 text-rose-300">
                        {t("Faltan", "Absent")}: {absentInGroup}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {group.athletes.map((ath) => {
                      const record = attendedRecordsOnDate.get(ath.athleteId);
                      const isPresent = Boolean(record);
                      return (
                        <div
                          key={ath.athleteId}
                          className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all ${
                            isPresent
                              ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-50 shadow-sm shadow-emerald-500/10"
                              : "border-rose-500/70 bg-rose-500/15 text-rose-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-white">
                              {ath.fullName}
                            </p>
                            <p className="font-mono text-[10px] text-amber-200">
                              {ath.athleteId}
                            </p>
                            <span
                              className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                isPresent
                                  ? "bg-emerald-500/30 text-emerald-200"
                                  : "bg-rose-500/30 text-rose-200"
                              }`}
                            >
                              {isPresent
                                ? `${t("Asistió", "Present")} · ${record?.method === "qr" ? "QR" : "ID"}`
                                : t("Sin asistencia", "Absent")}
                            </span>
                          </div>
                          {!isPresent && (
                            <button
                              type="button"
                              onClick={() => validateAndRecord(ath.athleteId, "manual")}
                              className="shrink-0 rounded-xl border border-white/20 bg-black/30 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-500 hover:text-slate-950 transition cursor-pointer"
                            >
                              {t("Validar", "Check in")}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}

    {/* REPORTE MENSUAL / POR DÍA / POR CATEGORÍA DE ASISTENCIAS E INASISTENCIAS */}
    {!restrictedAthlete && (
      <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              {t(
                "Reporte de Asistencias e Inasistencias",
                "Attendance & Absence Report"
              )}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {t(
                "Filtra por categoría, mes o día específico para contabilizar asistencias e inasistencias por atleta.",
                "Filter by category, month, or specific day to count attendance and absences per athlete."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                {t("Buscar por nombre o ID", "Search by name or ID")}
              </label>
              <input
                type="text"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder={t("Nombre del atleta...", "Athlete name...")}
                className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00B7A4] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                {t("Categoría / Grupo", "Category / Group")}
              </label>
              <select
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs font-semibold text-white"
              >
                <option value="TODAS">
                  {t("Toda la escuela", "Entire academy")}
                </option>
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                {t("Mes", "Month")}
              </label>
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => {
                  setReportMonth(e.target.value);
                  setReportDate("");
                }}
                className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                {t("Día específico (opcional)", "Specific day (optional)")}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                />
                {reportDate && (
                  <button
                    type="button"
                    onClick={() => setReportDate("")}
                    className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    {t("Todo el mes", "Full month")}
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={reportData.rows.length === 0}
              onClick={() =>
                generateAttendanceReportPdf({
                  categoryLabel:
                    reportCategory === "TODAS"
                      ? t("Toda la escuela", "Entire academy")
                      : reportCategory,
                  periodLabel: reportDate ? `Día ${reportDate}` : `Mes ${reportMonth}`,
                  totalSessionDays: reportData.totalSessionDays,
                  totalAthletes: reportData.rows.length,
                  totalPresent: reportData.totalPresent,
                  totalAbsent: reportData.totalAbsent,
                  groupSummary: reportData.groupSummary,
                  rows: reportData.rows,
                })
              }
              className="rounded-xl bg-[#00B7A4] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#14CEBA] disabled:opacity-40 cursor-pointer"
            >
              📄 {t("Descargar Reporte PDF", "Download PDF Report")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-white/10 bg-[#070B14] p-3">
            <span className="block text-[10px] uppercase text-slate-400">
              {t("Días contabilizados", "Days counted")}
            </span>
            <span className="text-lg font-black text-white">
              {reportData.totalSessionDays}
            </span>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#070B14] p-3">
            <span className="block text-[10px] uppercase text-slate-400">
              {t("Atletas en filtro", "Filtered athletes")}
            </span>
            <span className="text-lg font-black text-white">
              {reportData.rows.length}
            </span>
          </div>
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <span className="block text-[10px] uppercase text-emerald-300">
              {t("Total Asistencias", "Total Present")}
            </span>
            <span className="text-lg font-black text-emerald-300">
              {reportData.totalPresent}
            </span>
          </div>
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3">
            <span className="block text-[10px] uppercase text-rose-300">
              {t("Total Inasistencias", "Total Absences")}
            </span>
            <span className="text-lg font-black text-rose-300">
              {reportData.totalAbsent}
            </span>
          </div>
        </div>

        {reportData.rows.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            {t("No hay atletas en esta categoría.", "No athletes in this category.")}
          </p>
        ) : (
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-2xl border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#070B14] text-[11px] uppercase tracking-wider text-slate-400 border-b border-white/10">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">{t("Atleta", "Athlete")}</th>
                  <th className="px-4 py-3">{t("Grupo", "Group")}</th>
                  <th className="px-4 py-3 text-center">{t("Asistencias", "Present")}</th>
                  <th className="px-4 py-3 text-center">{t("Inasistencias", "Absences")}</th>
                  <th className="px-4 py-3 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-[#070B14]/60">
                {reportData.rows.map((row, idx) => {
                  const total = row.presentCount + row.absentCount;
                  const pct = total > 0 ? Math.round((row.presentCount / total) * 100) : 0;
                  return (
                    <tr key={row.athleteId} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-white">{row.fullName}</p>
                        <p className="font-mono text-[10px] text-amber-300">{row.athleteId}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">{row.category}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className="inline-block rounded-lg bg-emerald-500/20 px-2.5 py-0.5 font-extrabold text-emerald-300">
                          {row.presentCount}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span className="inline-block rounded-lg bg-rose-500/20 px-2.5 py-0.5 font-extrabold text-rose-300">
                          {row.absentCount}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-white">
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )}
    </div>
  );
}
