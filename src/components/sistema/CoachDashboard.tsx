"use client";

import { ChangeEvent, useEffect, useState, FormEvent } from "react";
import {
  AccountingCreditEntry,
  AccountingDebitEntry,
  ActivityScore,
  AthleteEvaluation,
  AthleteProfile,
  AuditActionType,
  CHEER_CATEGORIES,
  CHEER_POSITIONS,
  CoachCarnetProfile,
  DebitCategory,
  DropRequest,
  EvaluationActivity,
  EvaluationFormTemplate,
  RegistrationApplication,
  RequestStatus,
  SpecialCharge,
  SynergiaEvent,
  SynergiaState,
  SystemUser,
  YearEndPhoto,
  appendAuditLog,
  createRecordId,
  generateAthleteId,
  generateAthleteUsername,
  getAthletePaymentStatus,
  getCurrentMonthKey,
  getGroupFees,
  saveSynergiaState,
  syncScheduledPaymentReminders,
  syncSynergiaStateFromServer,
} from "@/lib/synergia-store";
import {
  generateAccountingLedgerPdf,
  generateAnalyticsPdf,
  generateAthleteProfilePdf,
  generateAthletesListPdf,
  generateEvaluationPdf,
  generatePaymentReceiptPdf,
} from "@/lib/pdf-report";
import {
  ReportPeriodMode,
  computeGroupReconciliation,
  generateFullAccountingExcel,
  generateFullAccountingPdf,
  generateGroupPaymentsExcel,
  generateGroupPaymentsPdf,
} from "@/lib/accounting-reports";
import { AthleteCarnet } from "@/components/AthleteCarnet";
import { CoachCarnet } from "@/components/CoachCarnet";
import { AttendanceControl } from "@/components/sistema/AttendanceControl";
import {
  AnalyticsState,
  formatDuration,
  loadAnalyticsState,
  resetAnalyticsState,
} from "@/lib/analytics-store";
import { useDevice } from "@/components/DeviceContext";
import { useI18n } from "@/components/I18nContext";

type CoachTab =
  | "menu"
  | "inscripcion"
  | "formularios"
  | "evaluacion"
  | "perfil"
  | "contabilidad"
  | "morosos"
  | "solicitudes"
  | "eventos"
  | "asistencia"
  | "metricas"
  | "usuarios"
  | "auditoria"
  | "carnet_entrenadores";

interface CoachDashboardProps {
  state: SynergiaState;
  onStateChange: (next: SynergiaState) => void;
  onLogout: () => void;
  currentUser?: SystemUser;
}

export function CoachDashboard({
  state,
  onStateChange,
  onLogout,
  currentUser,
}: CoachDashboardProps) {
  const { deviceType, isMobile, isTablet } = useDevice();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<CoachTab>("menu");

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      try {
        const savedTab = window.sessionStorage.getItem(
          "synergia_coach_active_tab"
        ) as CoachTab | null;
        if (savedTab) setActiveTab(savedTab);
      } catch {
        // ignore storage errors
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem("synergia_coach_active_tab", activeTab);
    } catch {
      // ignore storage errors
    }
    syncSynergiaStateFromServer()
      .then((synced) => {
        if (synced._updatedAt !== state._updatedAt) {
          onStateChange(synced);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Sincronización automática de recordatorios de pago los días 5, 10 y 15 de cada mes
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const { nextState, sentCount } = syncScheduledPaymentReminders(state);
      if (sentCount > 0) {
        onStateChange(nextState);
      }
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cita & Formalización modals/inline state
  const [citaAppId, setCitaAppId] = useState<string | null>(null);
  const [citaDate, setCitaDate] = useState("");
  const [citaTime, setCitaTime] = useState("");
  const [citaFormId, setCitaFormId] = useState(
    state.forms[0]?.id ?? ""
  );
  const [citaCategory, setCitaCategory] = useState<string>(CHEER_CATEGORIES[0]);
  const [lastCitaWa, setLastCitaWa] = useState<{
    athleteName: string;
    phoneDisplay: string;
    waUrl: string;
    message: string;
  } | null>(null);

  const [formalizeAppId, setFormalizeAppId] = useState<string | null>(null);
  const [formalizeCategory, setFormalizeCategory] = useState(
    CHEER_CATEGORIES[0]
  );

  // Formularios builder state
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState(CHEER_CATEGORIES[0]);
  const [draftActivities, setDraftActivities] = useState<EvaluationActivity[]>(
    []
  );
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [actDescription, setActDescription] = useState("");
  const [actWeight, setActWeight] = useState("20");

  // Evaluación state
  const [selectedEvalAppId, setSelectedEvalAppId] = useState<string>("");
  const [evalSearch, setEvalSearch] = useState("");
  const [evalGroupFilter, setEvalGroupFilter] = useState<string>("TODAS");
  const [evalFormId, setEvalFormId] = useState<string>("");
  const [evalItems, setEvalItems] = useState<ActivityScore[]>([]);
  const [evalNotes, setEvalNotes] = useState("");
  const [evalSavedMsg, setEvalSavedMsg] = useState<string | null>(null);
  const [deleteEvalTarget, setDeleteEvalTarget] = useState<{
    appId: string;
    evalIndex: number;
    formName: string;
    evaluatedAt: string;
  } | null>(null);
  const [deleteEvalPassword, setDeleteEvalPassword] = useState("");
  const [deleteEvalError, setDeleteEvalError] = useState<string | null>(null);

  // Perfil Atleta view state
  const [selectedAthleteId, setSelectedAthleteId] = useState<string | null>(
    null
  );
  const [athleteCategoryFilter, setAthleteCategoryFilter] =
    useState<string>("TODAS");
  const [lastFormalizedWa, setLastFormalizedWa] = useState<{
    athleteName: string;
    phoneDisplay: string;
    waUrl: string;
    message: string;
  } | null>(null);

  // Contabilidad y Morosos state
  const [accountingMonth, setAccountingMonth] = useState(getCurrentMonthKey());
  const [auditReportMode, setAuditReportMode] = useState<ReportPeriodMode>("month");
  const [auditReportYear, setAuditReportYear] = useState(
    getCurrentMonthKey().slice(0, 4)
  );
  const [auditGroupFilter, setAuditGroupFilter] = useState<string>("TODAS");
  const [groupFeesModalOpen, setGroupFeesModalOpen] = useState(false);
  const [groupFeeDrafts, setGroupFeeDrafts] = useState<
    Record<string, { monthlyFee: string; enrollmentFee: string }>
  >({});
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);

  // Eventos state (solo entrenadores)
  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState("");
  const [evTime, setEvTime] = useState("");
  const [evLocation, setEvLocation] = useState("Los Dos Caminos, Av. El Centro");
  const [evCategory, setEvCategory] = useState("Competencia");
  const [evDescription, setEvDescription] = useState("");
  const [evFlyerDataUrl, setEvFlyerDataUrl] = useState("");
  const [evTargetAll, setEvTargetAll] = useState(true);
  const [evSelectedCategories, setEvSelectedCategories] = useState<string[]>([]);
  const [evReminderDays, setEvReminderDays] = useState("3");
  const [evSendNotice, setEvSendNotice] = useState(true);
  const [evSavedMsg, setEvSavedMsg] = useState<string | null>(null);
  const [coachFlyerModal, setCoachFlyerModal] = useState<{
    title: string;
    url: string;
  } | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsState>(() =>
    loadAnalyticsState()
  );

  // Gestión de Usuarios Administradores / Entrenadores
  const [newSysFullName, setNewSysFullName] = useState("");
  const [newSysUsername, setNewSysUsername] = useState("");
  const [newSysPassword, setNewSysPassword] = useState("");
  const [newSysRole, setNewSysRole] = useState<"Administrador" | "Entrenador">(
    "Entrenador"
  );
  const [newSysAllowedGroups, setNewSysAllowedGroups] = useState<string[]>([]);
  const [sysUserError, setSysUserError] = useState<string | null>(null);
  const [sysUserSuccess, setSysUserSuccess] = useState<string | null>(null);
  const [editAthleteId, setEditAthleteId] = useState<string | null>(null);
  const [editAthUsername, setEditAthUsername] = useState("");
  const [editAthPassword, setEditAthPassword] = useState("");
  const [editAthCategory, setEditAthCategory] = useState<AthleteProfile["category"]>(
    CHEER_CATEGORIES[0]
  );
  const [editAthPosition, setEditAthPosition] = useState<AthleteProfile["position"]>(
    CHEER_POSITIONS[0]
  );
  const [promoteCategory, setPromoteCategory] = useState<string>(CHEER_CATEGORIES[0]);
  const [deleteConfirmAth, setDeleteConfirmAth] = useState<AthleteProfile | null>(null);
  const [deleteAuthPassword, setDeleteAuthPassword] = useState("");
  const [deleteAuthError, setDeleteAuthError] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState<AuditActionType | "TODOS">("TODOS");
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [accountingView, setAccountingView] = useState<"creditos" | "debitos">("creditos");
  const [creditDate, setCreditDate] = useState("");
  const [creditSource, setCreditSource] = useState("Patrocinio / Aporte");
  const [creditConcept, setCreditConcept] = useState("");
  const [creditAmount, setCreditAmount] = useState("");
  const [creditNotes, setCreditNotes] = useState("");
  const [debitCategory, setDebitCategory] = useState<DebitCategory>("Factura");
  const [debitDate, setDebitDate] = useState("");
  const [debitDocNum, setDebitDocNum] = useState("");
  const [debitBeneficiary, setDebitBeneficiary] = useState("");
  const [debitConcept, setDebitConcept] = useState("");
  const [debitAmount, setDebitAmount] = useState("");
  const [debitNotes, setDebitNotes] = useState("");
  const [debitFilterCategory, setDebitFilterCategory] = useState<DebitCategory | "TODOS">("TODOS");
  const [chargeTitle, setChargeTitle] = useState("");
  const [chargeAmount, setChargeAmount] = useState("");
  const [chargeDueDate, setChargeDueDate] = useState("");
  const [chargeDesc, setChargeDesc] = useState("");
  const [chargeMaxInstallments, setChargeMaxInstallments] = useState<1 | 2 | 3>(1);
  const [chargeTargetMode, setChargeTargetMode] = useState<"general" | "groups">("general");
  const [chargeTargetGroups, setChargeTargetGroups] = useState<string[]>([]);
  const [yearEndCaption, setYearEndCaption] = useState("");
  const [yearEndUploading, setYearEndUploading] = useState(false);
  const [specialChargeModalOpen, setSpecialChargeModalOpen] = useState(false);
  const [pendingPaymentsModalOpen, setPendingPaymentsModalOpen] = useState(false);
  const [selectedPendingPaymentId, setSelectedPendingPaymentId] = useState<string | null>(null);
  const [activeChargesModalOpen, setActiveChargesModalOpen] = useState(false);
  const [paymentProofsModalOpen, setPaymentProofsModalOpen] = useState(false);
  const [paymentProofSearch, setPaymentProofSearch] = useState("");
  const [paymentProofStatusFilter, setPaymentProofStatusFilter] = useState<
    "TODOS" | "pendiente" | "aprobado" | "rechazado"
  >("TODOS");
  const [athleteNameSearch, setAthleteNameSearch] = useState("");
  const [athleteAgeFilter, setAthleteAgeFilter] = useState("");
  const [reqFeedbackDrafts, setReqFeedbackDrafts] = useState<
    Record<string, { cost: string; deliveryDate: string; response: string }>
  >({});
  const [zelleReplyDrafts, setZelleReplyDrafts] = useState<Record<string, string>>({});
  const [coachNewPass, setCoachNewPass] = useState("");
  const [coachConfirmPass, setCoachConfirmPass] = useState("");
  const [coachPassError, setCoachPassError] = useState<string | null>(null);

  // Configuración de Carnet de Entrenadores
  const [ccUsername, setCcUsername] = useState(currentUser?.username ?? "felix");
  const [ccFullName, setCcFullName] = useState("");
  const [ccRoleTitle, setCcRoleTitle] = useState("Entrenador");
  const [ccDocId, setCcDocId] = useState("");
  const [ccSpecialty, setCcSpecialty] = useState("Porrismo · Niveles 1–5");
  const [ccBloodType, setCcBloodType] = useState("O+");
  const [ccPhone, setCcPhone] = useState("");
  const [ccPhotoDataUrl, setCcPhotoDataUrl] = useState("");
  const [selectedCoachCarnetId, setSelectedCoachCarnetId] = useState<string | null>(
    null
  );

  const isCoachOnly =
    currentUser?.role === "Entrenador" && currentUser?.accessLevel !== "admin";
  const coachAllowedGroups =
    isCoachOnly && Array.isArray(currentUser?.allowedGroups)
      ? currentUser.allowedGroups
      : null;

  useEffect(() => {
    if (activeTab === "metricas" || activeTab === "menu") {
      const raf = requestAnimationFrame(() => {
        setAnalytics(loadAnalyticsState());
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeTab]);

  const newApplicantsCount = state.applications.filter(
    (a) => a.status === "nuevo"
  ).length;
  const pendingApplications = state.applications.filter(
    (app) =>
      app.status !== "formalizado" &&
      !state.athletes.some((ath) => ath.applicationId === app.id)
  );

  function commitState(next: SynergiaState) {
    saveSynergiaState(next);
    onStateChange(next);
  }

  function logAndCommit(
    next: SynergiaState,
    action: AuditActionType,
    moduleName: string,
    detail: string
  ) {
    const logged = appendAuditLog(next, {
      actorUsername: currentUser?.username ?? "admin",
      actorName: currentUser?.fullName ?? "Administrador",
      actorRole: currentUser?.role ?? "Administrador",
      action,
      module: moduleName,
      detail,
    });
    commitState(logged);
  }

  function handleClearAuditLogs() {
    commitState({
      ...state,
      auditLogs: [],
    });
    setConfirmClearLogs(false);
  }

  function handleCoachCarnetPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCcPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSaveCoachCarnet(e: FormEvent) {
    e.preventDefault();
    if (!ccFullName.trim()) return;
    const existingList = state.coachCarnets ?? [];
    const existing = existingList.find(
      (c) => c.username.toLowerCase() === ccUsername.trim().toLowerCase()
    );
    const coachCode =
      existing?.coachCode ??
      `SYN-STAFF-${String(existingList.length + 1).padStart(3, "0")}`;
    const nextCarnet: CoachCarnetProfile = {
      id: existing?.id ?? createRecordId("ccarnet"),
      username: ccUsername.trim().toLowerCase() || "entrenador",
      fullName: ccFullName.trim().toUpperCase(),
      roleTitle: ccRoleTitle.trim() || "Entrenador",
      documentId: ccDocId.trim(),
      specialty: ccSpecialty.trim() || "Porrismo",
      bloodType: ccBloodType.trim() || "O+",
      phone: ccPhone.trim(),
      photoDataUrl: ccPhotoDataUrl || existing?.photoDataUrl,
      coachCode,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    const updatedList = existing
      ? existingList.map((c) => (c.id === existing.id ? nextCarnet : c))
      : [nextCarnet, ...existingList];

    logAndCommit(
      { ...state, coachCarnets: updatedList },
      existing ? "MODIFICACION" : "CREACION",
      "Carnet de Entrenadores",
      `Carnet de entrenador configurado para ${nextCarnet.fullName} (${nextCarnet.coachCode}).`
    );
    setSelectedCoachCarnetId(nextCarnet.id);
  }

  function handleDeleteCoachCarnet(carnet: CoachCarnetProfile) {
    const updatedList = (state.coachCarnets ?? []).filter(
      (c) => c.id !== carnet.id
    );
    logAndCommit(
      { ...state, coachCarnets: updatedList },
      "ELIMINACION",
      "Carnet de Entrenadores",
      `Eliminación del carnet de entrenador ${carnet.fullName} (${carnet.coachCode}).`
    );
    if (selectedCoachCarnetId === carnet.id) {
      setSelectedCoachCarnetId(null);
    }
  }

  async function handleUploadYearEndPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setYearEndUploading(true);
    try {
      const compressImage = (file: File): Promise<string> =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("read failed"));
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => {
              if (typeof reader.result === "string") resolve(reader.result);
              else reject(new Error("img failed"));
            };
            img.onload = () => {
              const maxW = 1100;
              const scale = img.width > maxW ? maxW / img.width : 1;
              const canvas = document.createElement("canvas");
              canvas.width = Math.max(1, Math.round(img.width * scale));
              canvas.height = Math.max(1, Math.round(img.height * scale));
              const ctx = canvas.getContext("2d");
              if (!ctx) {
                resolve(typeof reader.result === "string" ? reader.result : "");
                return;
              }
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              resolve(canvas.toDataURL("image/jpeg", 0.82));
            };
            img.src = typeof reader.result === "string" ? reader.result : "";
          };
          reader.readAsDataURL(file);
        });

      const uploaded: YearEndPhoto[] = [];
      for (const file of files) {
        const dataUrl = await compressImage(file);
        if (!dataUrl) continue;
        uploaded.push({
          id: createRecordId("ye2026"),
          imageDataUrl: dataUrl,
          caption: yearEndCaption.trim() || undefined,
          uploadedBy: currentUser?.fullName ?? currentUser?.username ?? "admin",
          createdAt: new Date().toISOString(),
        });
      }

      if (uploaded.length > 0) {
        logAndCommit(
          {
            ...state,
            yearEndPhotos: [...uploaded, ...(state.yearEndPhotos ?? [])],
          },
          "CREACION",
          "Cierre de Año 2026",
          `Se publicaron ${uploaded.length} foto(s) en la galería Cierre de Año 2026.`
        );
        setYearEndCaption("");
      }
    } finally {
      setYearEndUploading(false);
      e.target.value = "";
    }
  }

  function handleDeleteYearEndPhoto(photoId: string) {
    logAndCommit(
      {
        ...state,
        yearEndPhotos: (state.yearEndPhotos ?? []).filter((p) => p.id !== photoId),
      },
      "ELIMINACION",
      "Cierre de Año 2026",
      `Foto eliminada de la galería Cierre de Año 2026 (${photoId}).`
    );
  }

  function handleConfirmDeleteEvaluation(e: FormEvent) {
    e.preventDefault();
    if (!deleteEvalTarget) return;
    setDeleteEvalError(null);

    if (
      deleteEvalPassword.trim() !== (currentUser?.password ?? "").trim()
    ) {
      setDeleteEvalError(
        t(
          "Contraseña incorrecta. Ingresa tu clave de usuario para eliminar la prueba.",
          "Incorrect password. Enter your user password to delete this test."
        )
      );
      return;
    }

    const updatedApps = state.applications.map((app) => {
      if (app.id !== deleteEvalTarget.appId) return app;
      const history =
        app.evaluationHistory && app.evaluationHistory.length > 0
          ? [...app.evaluationHistory]
          : app.evaluation
          ? [app.evaluation]
          : [];
      const nextHistory = history.filter(
        (_, idx) => idx !== deleteEvalTarget.evalIndex
      );
      const nextLatest = nextHistory[0] ?? undefined;
      return {
        ...app,
        evaluation: nextLatest,
        evaluationHistory: nextHistory,
      };
    });

    logAndCommit(
      { ...state, applications: updatedApps },
      "ELIMINACION",
      "Evaluación y PDF",
      `Eliminación de prueba (${deleteEvalTarget.formName}) del historial por ${currentUser?.fullName ?? currentUser?.username}.`
    );
    setDeleteEvalTarget(null);
    setDeleteEvalPassword("");
    setDeleteEvalError(null);
    setEvalSavedMsg(
      t(
        "Prueba eliminada correctamente del historial.",
        "Test successfully removed from history."
      )
    );
  }

  function handleApproveDropAndDeleteAthlete(req: DropRequest) {
    const nextAthletes = state.athletes.filter(
      (a) => a.athleteId !== req.athleteId
    );
    const nextDropRequests = (state.dropRequests ?? []).map((d) =>
      d.id === req.id ? { ...d, status: "procesada" as const } : d
    );
    logAndCommit(
      {
        ...state,
        athletes: nextAthletes,
        dropRequests: nextDropRequests,
      },
      "ELIMINACION",
      "Perfil del Atleta",
      `Eliminación definitiva del atleta ${req.athleteName} (${req.athleteId}) tras solicitud de baja.`
    );
    if (selectedAthleteId === req.athleteId) {
      setSelectedAthleteId(null);
    }
  }

  function handleDismissDropRequest(reqId: string) {
    const nextDropRequests = (state.dropRequests ?? []).map((d) =>
      d.id === reqId ? { ...d, status: "procesada" as const } : d
    );
    logAndCommit(
      { ...state, dropRequests: nextDropRequests },
      "MODIFICACION",
      "Perfil del Atleta",
      `Solicitud de baja ${reqId} marcada como procesada / descartada.`
    );
  }

  function handleReplyZelleRequest(requestId: string) {
    const email = (zelleReplyDrafts[requestId] ?? "").trim();
    if (!email) return;
    const target = (state.zelleRequests ?? []).find((z) => z.id === requestId);
    const updated = (state.zelleRequests ?? []).map((z) =>
      z.id === requestId
        ? {
            ...z,
            status: "respondido" as const,
            zelleEmail: email,
            respondedBy: currentUser?.fullName ?? "Administrador",
            respondedAt: new Date().toISOString(),
          }
        : z
    );
    logAndCommit(
      { ...state, zelleRequests: updated },
      "MODIFICACION",
      "Contabilidad y Pagos",
      `Envió correo Zelle (${email}) a ${target?.athleteName ?? "atleta"}.`
    );
  }

  // --- INSCRIPCION ACTIONS ---
  function handleSaveCita(e: FormEvent) {
    e.preventDefault();
    if (!citaAppId) return;
    const citaApp = state.applications.find((a) => a.id === citaAppId);
    const now = new Date();
    const currentLocalDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const currentLocalTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const effectiveDate = citaDate.trim() || currentLocalDate;
    const effectiveTime = citaTime.trim() || currentLocalTime;
    const effectiveCategory = citaCategory || CHEER_CATEGORIES[0];

    const updatedApps = state.applications.map((app) =>
      app.id === citaAppId
        ? {
            ...app,
            status: "cita_asignada" as const,
            appointmentDate: effectiveDate,
            appointmentTime: effectiveTime,
            assignedFormId: citaFormId || state.forms[0]?.id,
            assignedCategory: effectiveCategory,
          }
        : app
    );
    logAndCommit(
      { ...state, applications: updatedApps },
      "MODIFICACION",
      "Inscripción",
      `Cita de evaluación asignada a ${citaApp?.fullName ?? citaAppId} (${effectiveDate} ${effectiveTime} · ${effectiveCategory}).`
    );

    const savedApp = updatedApps.find((a) => a.id === citaAppId) ?? citaApp;
    if (savedApp) {
      const rawPhone = (savedApp.repPhone || savedApp.phone || "").trim();
      let digits = rawPhone.replace(/\D/g, "");
      if (digits.startsWith("0")) {
        digits = `58${digits.slice(1)}`;
      }
      const recipientName =
        savedApp.isMinor && savedApp.repName
          ? savedApp.repName
          : savedApp.fullName;

      const isBellasArtes = effectiveCategory.toLowerCase().includes("bellas artes");
      const isDosCaminos = effectiveCategory.toLowerCase().includes("dos caminos");
      const locationLines = isBellasArtes
        ? [
            "📍 *Dirección (Sede Bellas Artes):* Galería de Arte Nacional, Bellas Artes, Caracas 1010",
            "🗺️ *Google Maps:* https://maps.app.goo.gl/6zn5GhKKC9QA9aXx5?g_st=aw",
          ]
        : isDosCaminos
        ? [
            "📍 *Dirección (Sede Los Dos Caminos):* Av. El Centro, Los Dos Caminos, Caracas 1071, Miranda",
            "🗺️ *Google Maps:* https://maps.app.goo.gl/CJdCAN3NnCqsErXAA?g_st=aw",
          ]
        : [
            "📍 *Sede Los Dos Caminos:* Av. El Centro, Caracas 1071 · https://maps.app.goo.gl/CJdCAN3NnCqsErXAA?g_st=aw",
            "📍 *Sede Bellas Artes:* Galería de Arte Nacional, Caracas 1010 · https://maps.app.goo.gl/6zn5GhKKC9QA9aXx5?g_st=aw",
          ];

      const citaMessage = [
        "https://youtube.com/shorts/QaAYWWLlXOw?si=BdLdTPypbeTTvzHi",
        "",
        "🌟 *SYNERGIA ALL STARS* 🌟",
        "_Escuela Deportiva Exclusiva de Porrismo (Cheerleading)_",
        "",
        `Hola *${recipientName}*, te confirmamos que la cita de evaluación para el aspirante ha sido programada:`,
        "",
        `• *Aspirante:* ${savedApp.fullName}`,
        `• *Código:* ${savedApp.trackingCode}`,
        `• *Grupo:* ${effectiveCategory}`,
        "• *Clase de Prueba:*",
        `• *Fecha:* ${effectiveDate}`,
        `• *Hora:* ${effectiveTime}`,
        "",
        ...locationLines,
        "",
        "📞 *Contacto:* Dir. Felix (+58 414-3311099) | Dir. Daniela (+58 424-1535062)",
        "",
        "👕 Por favor asistir 10 minutos antes con ropa deportiva cómoda, cabello recogido e hidratación.",
        "",
        "¡Te esperamos en SYNERGIA ALL STARS! 💪✨",
      ].join("\n");

      const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(
        citaMessage
      )}`;

      setLastCitaWa({
        athleteName: savedApp.fullName,
        phoneDisplay: rawPhone || "Sin teléfono registrado",
        waUrl,
        message: citaMessage,
      });

      if (digits.length >= 7 && typeof window !== "undefined") {
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
    }

    setCitaAppId(null);
    setCitaDate("");
    setCitaTime("");
  }

  function handleDeleteApplication(appId: string) {
    const targetApp = state.applications.find((a) => a.id === appId);
    const updatedApps = state.applications.filter((a) => a.id !== appId);
    logAndCommit(
      { ...state, applications: updatedApps },
      "ELIMINACION",
      "Inscripción",
      `Eliminación de solicitud de aspirante ${targetApp?.fullName ?? appId}.`
    );
  }

  function handleGoToEvaluation(app: RegistrationApplication) {
    const targetFormId =
      app.assignedFormId || state.forms[0]?.id || "";
    const template = state.forms.find((f) => f.id === targetFormId);

    setSelectedEvalAppId(app.id);
    setEvalFormId(targetFormId);
    setEvalNotes(app.evaluation?.coachNotes ?? "");
    setEvalSavedMsg(null);

    if (app.evaluation && app.evaluation.formId === targetFormId) {
      setEvalItems(app.evaluation.items);
    } else if (template) {
      setEvalItems(
        template.activities.map((act) => ({
          activityId: act.id,
          description: act.description,
          weight: act.weight,
          checked: false,
          score: 0,
        }))
      );
    } else {
      setEvalItems([]);
    }
    setActiveTab("evaluacion");
  }

  function handleFormalizeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!formalizeAppId) return;
    const app = state.applications.find((a) => a.id === formalizeAppId);
    if (!app) return;

    const { athleteId, correlativeNumber } = generateAthleteId(
      app.documentId,
      state.athletes
    );
    const username = generateAthleteUsername(app.fullName, state.athletes);

    const newAthlete: AthleteProfile = {
      athleteId,
      correlativeNumber,
      applicationId: app.id,
      username,
      password: "123456",
      mustChangePassword: true,
      fullName: app.fullName.trim().toUpperCase(),
      documentId: app.documentId,
      birthDate: app.birthDate,
      age: app.age,
      isMinor: app.isMinor,
      repName: app.repName,
      repDocumentId: app.repDocumentId,
      repPhone: app.repPhone,
      email: app.email,
      phone: app.phone,
      category: formalizeCategory,
      position: app.assignedPosition || "Por definir",
      bloodType: "",
      hasAllergies: false,
      allergiesDetail: "",
      medications: "",
      medicalNotes: "",
      homeAddress: "",
      emergencyContact: app.repName ?? "",
      emergencyPhone: app.repPhone ?? app.phone,
      photoDataUrl: "",
      profileCompleted: false,
      formalizedAt: new Date().toISOString(),
    };

    const updatedApps = state.applications.map((item) =>
      item.id === app.id
        ? {
            ...item,
            status: "formalizado" as const,
            assignedCategory: formalizeCategory,
          }
        : item
    );

    logAndCommit(
      {
        ...state,
        applications: updatedApps,
        athletes: [newAthlete, ...state.athletes],
      },
      "CREACION",
      "Inscripción",
      `Formalización de inscripción: ${newAthlete.fullName} (${newAthlete.athleteId}) · Grupo: ${newAthlete.category}.`
    );

    setFormalizeAppId(null);
    setSelectedAthleteId(newAthlete.athleteId);
    setActiveTab("perfil");

    // Construir mensaje formal de WhatsApp con datos de la escuela, del atleta y credenciales
    const rawPhone = (app.phone || app.repPhone || "").trim();
    let digits = rawPhone.replace(/\D/g, "");
    if (digits.startsWith("0")) {
      digits = `58${digits.slice(1)}`;
    }
    const formalMessage = [
      "🌟 *SYNERGIA ALL STARS* 🌟",
      "_Club Deportivo Exclusivo de Porrismo (Cheerleading)_",
      "📍 Sedes: Los Dos Caminos (Av. El Centro) / Bellas Artes (Galería de Arte Nacional), Caracas",
      "📞 Contacto: Dir. Felix (+58 414-3311099) | Dir. Daniela (+58 424-1535062)",
      "",
      "Estimado(a), nos complace informarle que la inscripción del atleta ha sido *FORMALIZADA* exitosamente:",
      "",
      `🏅 *Atleta:* ${newAthlete.fullName}`,
      `🪪 *Documento / Cédula:* ${newAthlete.documentId}`,
      `🆔 *ID Oficial:* ${newAthlete.athleteId}`,
      `🏆 *Grupo Asignado:* ${newAthlete.category}`,
      ...(app.isMinor && app.repName
        ? [`👨‍👩‍👧 *Representante:* ${app.repName}`]
        : []),
      "",
      "🔐 *CREDENCIALES DE INGRESO AL SISTEMA:*",
      `• *Usuario:* ${newAthlete.username}`,
      `• *Clave provisional:* 123456`,
      "",
      "📲 Ingresa a nuestra plataforma en la sección *Ingresar al Sistema*, actualiza tu clave provisional, completa el formulario oficial con tu foto tipo carnet en fondo blanco y obtén tu *Carnet Oficial con Código QR*.",
      "",
      "¡Bienvenidos a la familia *SYNERGIA ALL STARS*! 💙💜",
    ].join("\n");

    const waUrl = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(formalMessage)}`
      : `https://wa.me/?text=${encodeURIComponent(formalMessage)}`;

    setLastFormalizedWa({
      athleteName: newAthlete.fullName,
      phoneDisplay: rawPhone || "Sin número registrado",
      waUrl,
      message: formalMessage,
    });

    if (typeof window !== "undefined") {
      window.open(waUrl, "_blank", "noopener,noreferrer");
    }
  }

  // --- FORMULARIOS ACTIONS ---
  function handleAddActivityModal(e: FormEvent) {
    e.preventDefault();
    const w = Math.max(1, Number(actWeight) || 10);
    setDraftActivities((prev) => [
      ...prev,
      {
        id: `act-${Date.now()}`,
        description: actDescription.trim(),
        weight: w,
      },
    ]);
    setActDescription("");
    setActWeight("20");
    setShowActivityModal(false);
  }

  function handleSaveFormTemplate(e: FormEvent) {
    e.preventDefault();
    if (!formName.trim() || draftActivities.length === 0) return;

    if (editingFormId) {
      const updatedForms = state.forms.map((f) =>
        f.id === editingFormId
          ? {
              ...f,
              name: formName.trim(),
              category: formCategory,
              activities: draftActivities,
            }
          : f
      );
      logAndCommit(
        { ...state, forms: updatedForms },
        "MODIFICACION",
        "Formularios",
        `Formulario de evaluación "${formName.trim()}" (${formCategory}) actualizado.`
      );
      setEditingFormId(null);
      setFormName("");
      setDraftActivities([]);
      return;
    }

    const newTemplate: EvaluationFormTemplate = {
      id: `form-${Date.now()}`,
      name: formName.trim(),
      category: formCategory,
      activities: draftActivities,
    };

    logAndCommit(
      {
        ...state,
        forms: [newTemplate, ...state.forms],
      },
      "CREACION",
      "Formularios",
      `Nuevo formulario creado: "${newTemplate.name}" (${newTemplate.category}).`
    );

    setFormName("");
    setDraftActivities([]);
  }

  function handleStartEditForm(form: EvaluationFormTemplate) {
    setEditingFormId(form.id);
    setFormName(form.name);
    setFormCategory(form.category);
    setDraftActivities(form.activities.map((a) => ({ ...a })));
  }

  function handleCancelEditForm() {
    setEditingFormId(null);
    setFormName("");
    setFormCategory(CHEER_CATEGORIES[0]);
    setDraftActivities([]);
  }

  function handleDeleteFormTemplate(formId: string) {
    if (state.forms.length <= 1) return;
    const targetForm = state.forms.find((f) => f.id === formId);
    const updatedForms = state.forms.filter((f) => f.id !== formId);
    if (editingFormId === formId) {
      handleCancelEditForm();
    }
    logAndCommit(
      { ...state, forms: updatedForms },
      "ELIMINACION",
      "Formularios",
      `Formulario "${targetForm?.name ?? formId}" eliminado.`
    );
  }

  // --- EVALUACION ACTIONS ---
  function handleSelectEvalAthlete(appId: string) {
    const app = state.applications.find((a) => a.id === appId);
    if (!app) return;
    handleGoToEvaluation(app);
  }

  function handleSelectRegisteredAthleteForEval(ath: AthleteProfile) {
    setPromoteCategory(ath.category);
    const existingApp = state.applications.find(
      (a) => a.id === ath.applicationId || a.id === `APP-${ath.athleteId}`
    );
    if (existingApp) {
      handleGoToEvaluation(existingApp);
      return;
    }

    const fallbackAppId = ath.applicationId || `APP-${ath.athleteId}`;
    const createdApp: RegistrationApplication = {
      id: fallbackAppId,
      trackingCode: ath.athleteId,
      createdAt: ath.clubJoinDate || new Date().toISOString(),
      birthDate: ath.birthDate,
      age: ath.age,
      isMinor: ath.isMinor,
      isUnderNine: ath.age < 9,
      fullName: ath.fullName.trim().toUpperCase(),
      documentId: ath.documentId,
      phone: ath.phone,
      email: ath.email,
      notes: "",
      repName: ath.repName,
      repPhone: ath.repPhone,
      status: "formalizado",
    };

    commitState({
      ...state,
      applications: [createdApp, ...state.applications],
      athletes: state.athletes.map((a) =>
        a.athleteId === ath.athleteId && !a.applicationId
          ? { ...a, applicationId: fallbackAppId }
          : a
      ),
    });
    handleGoToEvaluation(createdApp);
  }

  function handlePromoteAthleteCategory() {
    if (!currentEvalApp) return;
    const targetAth = state.athletes.find(
      (a) =>
        a.applicationId === currentEvalApp.id ||
        `APP-${a.athleteId}` === currentEvalApp.id
    );
    if (!targetAth) return;

    logAndCommit(
      {
        ...state,
        athletes: state.athletes.map((a) =>
          a.athleteId === targetAth.athleteId
            ? { ...a, category: promoteCategory }
            : a
        ),
      },
      "MODIFICACION",
      "Evaluación y PDF",
      `Ascenso/cambio de grupo de ${targetAth.fullName} (${targetAth.athleteId}) a "${promoteCategory}".`
    );
    setEvalSavedMsg(
      t(
        `Grupo de ${targetAth.fullName} actualizado a "${promoteCategory}".`,
        `${targetAth.fullName}'s group updated to "${promoteCategory}".`
      )
    );
  }

  function handleChangeEvalForm(newFormId: string) {
    setEvalFormId(newFormId);
    const template = state.forms.find((f) => f.id === newFormId);
    if (template) {
      setEvalItems(
        template.activities.map((act) => ({
          activityId: act.id,
          description: act.description,
          weight: act.weight,
          checked: false,
          score: 0,
        }))
      );
    }
  }

  function toggleActivityCheck(activityId: string) {
    setEvalItems((prev) =>
      prev.map((item) => {
        if (item.activityId !== activityId) return item;
        const nextChecked = !item.checked;
        return {
          ...item,
          checked: nextChecked,
          score: nextChecked ? item.weight : 0,
        };
      })
    );
  }

  function updateActivityScore(activityId: string, val: string) {
    const num = Math.max(0, Number(val) || 0);
    setEvalItems((prev) =>
      prev.map((item) =>
        item.activityId === activityId
          ? {
              ...item,
              score: Math.min(num, item.weight),
              checked: num > 0,
            }
          : item
      )
    );
  }

  function handleStartNewAdditionalEval() {
    const template =
      state.forms.find((f) => f.id === evalFormId) ?? state.forms[0];
    if (!template) return;
    setEvalFormId(template.id);
    setEvalItems(
      template.activities.map((act) => ({
        activityId: act.id,
        description: act.description,
        weight: act.weight,
        checked: false,
        score: 0,
      }))
    );
    setEvalNotes("");
    setEvalSavedMsg(
      t(
        "Lista de actividades reiniciada para nueva prueba / evaluación adicional.",
        "Activity checklist reset for a new additional test / evaluation."
      )
    );
  }

  function handleSaveEvaluation() {
    if (!selectedEvalAppId) return;
    const template = state.forms.find((f) => f.id === evalFormId);
    if (!template) return;

    const totalScore = evalItems.reduce((sum, i) => sum + i.score, 0);
    const maxScore = evalItems.reduce((sum, i) => sum + i.weight, 0);

    const newEval: AthleteEvaluation = {
      formId: template.id,
      formName: template.name,
      category: template.category,
      evaluatedAt: new Date().toISOString(),
      items: evalItems,
      totalScore,
      maxScore,
      coachNotes: evalNotes,
    };

    const updatedApps = state.applications.map((app) => {
      if (app.id !== selectedEvalAppId) return app;
      const prevHistory =
        app.evaluationHistory ?? (app.evaluation ? [app.evaluation] : []);
      return {
        ...app,
        status:
          app.status === "formalizado"
            ? ("formalizado" as const)
            : ("evaluado" as const),
        assignedFormId: template.id,
        evaluation: newEval,
        evaluationHistory: [newEval, ...prevHistory],
      };
    });

    const evalApp = state.applications.find((a) => a.id === selectedEvalAppId);
    logAndCommit(
      { ...state, applications: updatedApps },
      "EVALUACION",
      "Evaluación y PDF",
      `Evaluación guardada para ${evalApp?.fullName ?? selectedEvalAppId} (${totalScore}/${maxScore} pts · ${template.name}).`
    );
    setEvalSavedMsg(
      `Evaluación guardada (${totalScore} / ${maxScore} pts). Ya puedes generar el reporte PDF.`
    );
  }

  const currentEvalApp = state.applications.find(
    (a) => a.id === selectedEvalAppId
  );

  const filteredEvalApps = state.applications.filter((a) => {
    if (a.status === "formalizado") return false;
    const matchesSearch = a.fullName
      .toLowerCase()
      .includes(evalSearch.toLowerCase());
    if (!matchesSearch) return false;
    const appGroup = a.assignedCategory || a.evaluation?.category || "";
    if (coachAllowedGroups && (!appGroup || !coachAllowedGroups.includes(appGroup))) {
      return false;
    }
    if (evalGroupFilter === "TODAS") return true;
    return appGroup === evalGroupFilter;
  });

  const filteredRegisteredForEval = state.athletes.filter((a) => {
    if (coachAllowedGroups && !coachAllowedGroups.includes(a.category)) {
      return false;
    }
    const matchesGroup =
      evalGroupFilter === "TODAS" || a.category === evalGroupFilter;
    if (!matchesGroup) return false;
    return (
      a.fullName.toLowerCase().includes(evalSearch.toLowerCase()) ||
      a.athleteId.toLowerCase().includes(evalSearch.toLowerCase())
    );
  });

  const pendingDropRequests = (state.dropRequests ?? []).filter(
    (d) => d.status === "pendiente"
  );

  const selectedAthlete =
    state.athletes.find((a) => a.athleteId === selectedAthleteId) ??
    state.athletes[0] ??
    null;

  // --- CONTABILIDAD, PAGOS, MOROSOS Y SOLICITUDES ---
  const pendingPaymentsCount = state.payments.filter(
    (p) => p.status === "pendiente"
  ).length;
  const pendingRequestsCount = state.materialRequests.filter(
    (r) => r.status === "pendiente"
  ).length;

  const approvedForMonth = state.payments.filter(
    (p) => p.monthKey === accountingMonth && p.status === "aprobado"
  );
  const totalExpectedMonth = state.athletes.reduce(
    (sum, ath) => sum + getGroupFees(state, ath.category).monthlyFee,
    0
  );
  const totalApprovedMonth = approvedForMonth.reduce(
    (sum, p) => sum + p.amount,
    0
  );
  const totalPendingDebtMonth = Math.max(
    0,
    totalExpectedMonth - totalApprovedMonth
  );

  const specialCreditsMonth = (state.specialCredits ?? []).filter(
    (c) => c.monthKey === accountingMonth
  );
  const totalSpecialCreditsMonth = specialCreditsMonth.reduce(
    (sum, c) => sum + c.amount,
    0
  );
  const totalCreditsMonth = totalApprovedMonth + totalSpecialCreditsMonth;

  const debitExpensesMonth = (state.debitExpenses ?? []).filter(
    (d) => d.monthKey === accountingMonth
  );
  const totalDebitsMonth = debitExpensesMonth.reduce(
    (sum, d) => sum + d.amount,
    0
  );
  const netBalanceMonth = totalCreditsMonth - totalDebitsMonth;

  function handleAddSpecialCredit(e: FormEvent) {
    e.preventDefault();
    const amountNum = Number(creditAmount);
    if (!creditConcept.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      return;
    }
    const entry: AccountingCreditEntry = {
      id: createRecordId("cred"),
      monthKey: accountingMonth,
      date: creditDate || new Date().toISOString().slice(0, 10),
      source: creditSource.trim() || "Pago Especial",
      concept: creditConcept.trim(),
      amount: amountNum,
      notes: creditNotes.trim() || undefined,
      recordedBy: currentUser?.username ?? "admin",
      createdAt: new Date().toISOString(),
    };
    logAndCommit(
      {
        ...state,
        specialCredits: [entry, ...(state.specialCredits ?? [])],
      },
      "CREACION",
      "Contabilidad (Créditos)",
      `Ingreso especial registrado: ${entry.concept} ($${entry.amount.toFixed(2)} · ${entry.source}).`
    );
    setCreditConcept("");
    setCreditAmount("");
    setCreditNotes("");
  }

  function handleDeleteSpecialCredit(id: string) {
    const target = (state.specialCredits ?? []).find((c) => c.id === id);
    logAndCommit(
      {
        ...state,
        specialCredits: (state.specialCredits ?? []).filter((c) => c.id !== id),
      },
      "ELIMINACION",
      "Contabilidad (Créditos)",
      `Ingreso especial eliminado: ${target?.concept ?? id} ($${target?.amount.toFixed(2) ?? "0.00"}).`
    );
  }

  function handleAddDebitExpense(e: FormEvent) {
    e.preventDefault();
    const amountNum = Number(debitAmount);
    if (
      !debitBeneficiary.trim() ||
      !debitConcept.trim() ||
      !Number.isFinite(amountNum) ||
      amountNum <= 0
    ) {
      return;
    }
    const entry: AccountingDebitEntry = {
      id: createRecordId("deb"),
      monthKey: accountingMonth,
      date: debitDate || new Date().toISOString().slice(0, 10),
      category: debitCategory,
      documentNumber: debitDocNum.trim() || undefined,
      beneficiary: debitBeneficiary.trim(),
      concept: debitConcept.trim(),
      amount: amountNum,
      notes: debitNotes.trim() || undefined,
      recordedBy: currentUser?.username ?? "admin",
      createdAt: new Date().toISOString(),
    };
    logAndCommit(
      {
        ...state,
        debitExpenses: [entry, ...(state.debitExpenses ?? [])],
      },
      "CREACION",
      "Contabilidad (Débitos)",
      `Gasto (${entry.category}) registrado: ${entry.concept} · ${entry.beneficiary} ($${entry.amount.toFixed(2)}).`
    );
    setDebitDocNum("");
    setDebitBeneficiary("");
    setDebitConcept("");
    setDebitAmount("");
    setDebitNotes("");
  }

  function handleDeleteDebitExpense(id: string) {
    const target = (state.debitExpenses ?? []).find((d) => d.id === id);
    logAndCommit(
      {
        ...state,
        debitExpenses: (state.debitExpenses ?? []).filter((d) => d.id !== id),
      },
      "ELIMINACION",
      "Contabilidad (Débitos)",
      `Gasto eliminado: ${target?.concept ?? id} ($${target?.amount.toFixed(2) ?? "0.00"}).`
    );
  }

  function handleAddSpecialCharge(e: FormEvent) {
    e.preventDefault();
    const amountNum = Number(chargeAmount);
    if (!chargeTitle.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      return;
    }
    if (chargeTargetMode === "groups" && chargeTargetGroups.length === 0) {
      return;
    }
    const resolvedTargets =
      chargeTargetMode === "general" ? ["GENERAL"] : chargeTargetGroups;
    const newCharge: SpecialCharge = {
      id: createRecordId("chg"),
      title: chargeTitle.trim(),
      description: chargeDesc.trim() || undefined,
      amount: amountNum,
      dueDate: chargeDueDate || undefined,
      allowInstallments: chargeMaxInstallments > 1,
      maxInstallments:
        chargeMaxInstallments > 1 ? (chargeMaxInstallments as 2 | 3) : undefined,
      targetGroups: resolvedTargets,
      createdAt: new Date().toISOString(),
      createdBy: currentUser?.username ?? "admin",
    };
    logAndCommit(
      {
        ...state,
        specialCharges: [newCharge, ...(state.specialCharges ?? [])],
      },
      "CREACION",
      "Contabilidad (Cobros Especiales)",
      `Cobro extraordinario/torneo creado: "${newCharge.title}" ($${newCharge.amount.toFixed(2)})${newCharge.allowInstallments ? ` · Hasta ${newCharge.maxInstallments} pagos` : ""} · Alcance: ${chargeTargetMode === "general" ? "General" : chargeTargetGroups.join(", ")}.`
    );
    setChargeTitle("");
    setChargeAmount("");
    setChargeDueDate("");
    setChargeDesc("");
    setChargeMaxInstallments(1);
    setChargeTargetMode("general");
    setChargeTargetGroups([]);
    setSpecialChargeModalOpen(false);
  }

  function handleDeleteSpecialCharge(id: string) {
    const target = (state.specialCharges ?? []).find((c) => c.id === id);
    logAndCommit(
      {
        ...state,
        specialCharges: (state.specialCharges ?? []).filter((c) => c.id !== id),
      },
      "ELIMINACION",
      "Contabilidad (Cobros Especiales)",
      `Cobro extraordinario eliminado: "${target?.title ?? id}".`
    );
  }

  function handleSaveRequestFeedback(requestId: string, nextStatus?: RequestStatus) {
    const targetReq = state.materialRequests.find((r) => r.id === requestId);
    if (!targetReq) return;
    const draft = reqFeedbackDrafts[requestId];
    const parsedCost =
      draft && draft.cost.trim() !== ""
        ? Number(draft.cost)
        : targetReq.estimatedCost;
    const deliveryDate =
      draft && draft.deliveryDate.trim() !== ""
        ? draft.deliveryDate
        : targetReq.deliveryDate;
    const coachResponse =
      draft && draft.response.trim() !== ""
        ? draft.response.trim()
        : targetReq.coachResponse;

    const updated = state.materialRequests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: nextStatus ?? (r.status === "pendiente" ? "aprobado" : r.status),
            estimatedCost:
              parsedCost !== undefined && Number.isFinite(parsedCost)
                ? parsedCost
                : r.estimatedCost,
            deliveryDate,
            coachResponse,
          }
        : r
    );
    logAndCommit(
      { ...state, materialRequests: updated },
      "MODIFICACION",
      "Solicitudes",
      `Respuesta enviada a ${targetReq.athleteName} (${targetReq.itemType}): Costo $${parsedCost ?? 0}, entrega ${deliveryDate ?? "por definir"}.`
    );
  }

  const defaultersList = state.athletes.filter((ath) => {
    const paidThisMonth = approvedForMonth
      .filter((p) => p.athleteId === ath.athleteId)
      .reduce((s, p) => s + p.amount, 0);
    return paidThisMonth < getGroupFees(state, ath.category).monthlyFee;
  });

  function handleReviewPayment(
    paymentId: string,
    decision: "aprobado" | "rechazado"
  ) {
    const updated = state.payments.map((p) =>
      p.id === paymentId
        ? {
            ...p,
            status: decision,
            reviewedAt: new Date().toISOString(),
            reviewedBy: currentUser?.username ?? "coach",
          }
        : p
    );
    const targetPayment = state.payments.find((p) => p.id === paymentId);
    logAndCommit(
      { ...state, payments: updated },
      "MODIFICACION",
      "Contabilidad",
      `Pago ${paymentId} (${targetPayment?.athleteName ?? ""}) marcado como ${decision}.`
    );
  }

  function handleToggleMonthlyAbono() {
    const nextAllow = !(state.allowMonthlyAbono ?? true);
    logAndCommit(
      { ...state, allowMonthlyAbono: nextAllow },
      "MODIFICACION",
      "Contabilidad",
      `Sistema de abonos mensuales ${nextAllow ? "habilitado" : "deshabilitado"}.`
    );
  }

  function openGroupFeesModal() {
    const drafts: Record<string, { monthlyFee: string; enrollmentFee: string }> = {};
    for (const cat of CHEER_CATEGORIES) {
      const fees = getGroupFees(state, cat);
      drafts[cat] = {
        monthlyFee: String(fees.monthlyFee),
        enrollmentFee: String(fees.enrollmentFee),
      };
    }
    setGroupFeeDrafts(drafts);
    setGroupFeesModalOpen(true);
  }

  function handleSaveGroupFees(e: FormEvent) {
    e.preventDefault();
    const nextGroupFees: Record<string, { monthlyFee: number; enrollmentFee: number }> = {
      ...(state.groupFees ?? {}),
    };
    for (const cat of CHEER_CATEGORIES) {
      const draft = groupFeeDrafts[cat];
      if (!draft) continue;
      nextGroupFees[cat] = {
        monthlyFee: Math.max(1, Number(draft.monthlyFee) || state.monthlyFee || 30),
        enrollmentFee: Math.max(1, Number(draft.enrollmentFee) || state.enrollmentFee || 30),
      };
    }
    logAndCommit(
      { ...state, groupFees: nextGroupFees },
      "MODIFICACION",
      "Contabilidad",
      "Tarifas de mensualidad e inscripción por grupo actualizadas."
    );
    setGroupFeesModalOpen(false);
  }

  function handleSendPaymentNotification(athleteId: string, fullName: string) {
    const notif = {
      id: createRecordId(`notif-${athleteId}`),
      athleteId,
      monthKey: accountingMonth,
      message: t(
        `Recordatorio de pago (${accountingMonth}): Los pagos de mensualidad se reciben hasta el 15 de cada mes. Por favor registra tu comprobante en el Módulo de Pagos.`,
        `Payment reminder (${accountingMonth}): Monthly payments are due by the 15th of each month. Please submit your payment in the Payments Module.`
      ),
      createdAt: new Date().toISOString(),
      read: false,
    };
    commitState({
      ...state,
      paymentNotifications: [notif, ...state.paymentNotifications],
    });
    setNotifyFeedback(
      t(
        `Notificación de pago enviada a ${fullName}.`,
        `Payment notification sent to ${fullName}.`
      )
    );
  }

  function handleNotifyAllDefaulters() {
    if (defaultersList.length === 0) return;
    const batch = defaultersList.map((ath) => ({
      id: createRecordId(`notif-${ath.athleteId}`),
      athleteId: ath.athleteId,
      monthKey: accountingMonth,
      message: t(
        `Recordatorio de pago (${accountingMonth}): Tu mensualidad está pendiente (límite día 15). Registra tu pago en el Módulo de Pagos.`,
        `Payment reminder (${accountingMonth}): Your monthly fee is pending (due 15th). Submit your payment in the Payments Module.`
      ),
      createdAt: new Date().toISOString(),
      read: false,
    }));
    commitState({
      ...state,
      paymentNotifications: [...batch, ...state.paymentNotifications],
    });
    setNotifyFeedback(
      t(
        `Se enviaron ${batch.length} notificaciones de pago a los atletas morosos.`,
        `Sent ${batch.length} payment notifications to overdue athletes.`
      )
    );
  }

  function handleUpdateRequestStatus(
    requestId: string,
    nextStatus: RequestStatus
  ) {
    const updated = state.materialRequests.map((r) =>
      r.id === requestId ? { ...r, status: nextStatus } : r
    );
    const targetReq = state.materialRequests.find((r) => r.id === requestId);
    logAndCommit(
      { ...state, materialRequests: updated },
      "MODIFICACION",
      "Solicitudes",
      `Solicitud de ${targetReq?.athleteName ?? requestId} (${targetReq?.itemType ?? ""}) actualizada a "${nextStatus}".`
    );
  }

  // --- EVENTOS (SOLO ENTRENADORES) ---
  function handleEvFlyerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEvFlyerDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function toggleEvCategory(cat: string) {
    setEvTargetAll(false);
    setEvSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  function handleAddEvent(e: FormEvent) {
    e.preventDefault();
    setEvSavedMsg(null);
    if (!evTitle.trim() || !evDate) return;

    const targetCategories =
      evTargetAll || evSelectedCategories.length === 0
        ? ["TODAS"]
        : evSelectedCategories;
    const reminderDays = Math.max(0, Number(evReminderDays) || 0);
    const eventId = createRecordId("ev");

    const newEv: SynergiaEvent = {
      id: eventId,
      date: evDate,
      title: evTitle.trim(),
      time: evTime.trim() || "Por definir",
      location: evLocation.trim() || "Sede Principal",
      description: evDescription.trim(),
      category: evCategory.trim() || "Evento",
      flyerDataUrl: evFlyerDataUrl || undefined,
      targetCategories,
      reminderDaysBefore: reminderDays,
    };

    const nextNotifications = evSendNotice
      ? [
          {
            id: createRecordId("evnotif"),
            eventId,
            eventTitle: newEv.title,
            eventDate: newEv.date,
            eventTime: newEv.time,
            eventLocation: newEv.location,
            reminderDaysBefore: reminderDays,
            targetCategories,
            message:
              newEv.description ||
              t(
                `Próximo evento el ${newEv.date} a las ${newEv.time} en ${newEv.location}.`,
                `Upcoming event on ${newEv.date} at ${newEv.time} in ${newEv.location}.`
              ),
            flyerDataUrl: newEv.flyerDataUrl,
            createdAt: new Date().toISOString(),
            readByAthleteIds: [],
          },
          ...state.eventNotifications,
        ]
      : state.eventNotifications;

    logAndCommit(
      {
        ...state,
        events: [newEv, ...state.events],
        eventNotifications: nextNotifications,
      },
      "CREACION",
      "Eventos",
      `Publicación de evento "${newEv.title}" (${newEv.date}).`
    );

    setEvTitle("");
    setEvDate("");
    setEvTime("");
    setEvDescription("");
    setEvFlyerDataUrl("");
    setEvSavedMsg(
      evSendNotice
        ? t(
            "Evento publicado y aviso enviado a los grupos seleccionados.",
            "Event published and notice sent to selected categories."
          )
        : t(
            "Evento publicado en el calendario público correctamente.",
            "Event published to the public calendar successfully."
          )
    );
  }

  function handleDeleteEvent(eventId: string) {
    const targetEv = state.events.find((ev) => ev.id === eventId);
    logAndCommit(
      {
        ...state,
        events: state.events.filter((ev) => ev.id !== eventId),
        eventNotifications: state.eventNotifications.filter(
          (n) => n.eventId !== eventId
        ),
      },
      "ELIMINACION",
      "Eventos",
      `Eliminación de evento "${targetEv?.title ?? eventId}".`
    );
  }

  function handleCreateSystemUser(e: FormEvent) {
    e.preventDefault();
    setSysUserError(null);
    setSysUserSuccess(null);

    const cleanUsername = newSysUsername.trim().toLowerCase();
    if (!newSysFullName.trim() || !cleanUsername || !newSysPassword.trim()) {
      setSysUserError(
        t("Completa todos los campos obligatorios.", "Complete all required fields.")
      );
      return;
    }

    if (newSysRole === "Entrenador" && newSysAllowedGroups.length === 0) {
      setSysUserError(
        t(
          "Selecciona al menos un grupo que el entrenador pueda visualizar.",
          "Select at least one group the coach can view."
        )
      );
      return;
    }

    const exists = state.systemUsers.some(
      (u) => u.username.toLowerCase() === cleanUsername
    );
    if (exists) {
      setSysUserError(
        t(
          `El usuario "${cleanUsername}" ya existe en el sistema.`,
          `Username "${cleanUsername}" already exists.`
        )
      );
      return;
    }

    const created: SystemUser = {
      username: cleanUsername,
      password: newSysPassword.trim(),
      role: newSysRole,
      fullName: newSysFullName.trim(),
      accessLevel: newSysRole === "Administrador" ? "admin" : "estandar",
      mustChangePassword: newSysRole === "Entrenador",
      allowedGroups:
        newSysRole === "Entrenador" ? newSysAllowedGroups : undefined,
    };

    logAndCommit(
      {
        ...state,
        systemUsers: [...state.systemUsers, created],
      },
      "CREACION",
      "Usuarios del Sistema",
      `Creación de usuario ${created.role}: "${created.username}" (${created.fullName})${
        created.allowedGroups
          ? ` · Grupos: ${created.allowedGroups.join(", ")}`
          : ""
      }.`
    );

    setNewSysFullName("");
    setNewSysUsername("");
    setNewSysPassword("");
    setNewSysAllowedGroups([]);
    setSysUserSuccess(
      t(
        `Usuario "${created.username}" (${created.role}) creado correctamente.`,
        `User "${created.username}" (${created.role}) created successfully.`
      )
    );
  }

  function handleToggleCoachAllowedGroup(targetUsername: string, group: string) {
    const allGroups = Array.from(
      new Set([
        ...CHEER_CATEGORIES,
        ...state.athletes.map((a) => a.category).filter(Boolean),
      ])
    );
    const updatedUsers = state.systemUsers.map((u) => {
      if (u.username.toLowerCase() !== targetUsername.toLowerCase()) return u;
      const current = Array.isArray(u.allowedGroups)
        ? u.allowedGroups
        : allGroups;
      const next = current.includes(group)
        ? current.filter((g) => g !== group)
        : [...current, group];
      return { ...u, allowedGroups: next };
    });
    logAndCommit(
      { ...state, systemUsers: updatedUsers },
      "MODIFICACION",
      "Usuarios del Sistema",
      `Actualización de grupos permitidos para @${targetUsername}.`
    );
  }

  function handleDeleteSystemUser(targetUsername: string) {
    if (["admin", "felix", "daniela"].includes(targetUsername.toLowerCase())) {
      return;
    }
    logAndCommit(
      {
        ...state,
        systemUsers: state.systemUsers.filter(
          (u) => u.username.toLowerCase() !== targetUsername.toLowerCase()
        ),
      },
      "ELIMINACION",
      "Usuarios del Sistema",
      `Eliminación de usuario administrador "${targetUsername}".`
    );
  }

  function handleStartEditAthleteUser(ath: AthleteProfile) {
    setSysUserError(null);
    setSysUserSuccess(null);
    setEditAthleteId(ath.athleteId);
    setEditAthUsername(ath.username);
    setEditAthPassword(ath.password);
    setEditAthCategory(ath.category);
    setEditAthPosition(ath.position);
  }

  function handleSaveEditAthleteUser(e: FormEvent) {
    e.preventDefault();
    if (!editAthleteId) return;
    setSysUserError(null);
    setSysUserSuccess(null);

    const cleanUser = editAthUsername.trim().toLowerCase();
    const cleanPass = editAthPassword.trim();

    if (!cleanUser || !cleanPass) {
      setSysUserError(
        t(
          "El usuario y la contraseña no pueden estar vacíos.",
          "Username and password cannot be empty."
        )
      );
      return;
    }

    const existsInSystem = state.systemUsers.some(
      (u) => u.username.toLowerCase() === cleanUser
    );
    const existsInOtherAthlete = state.athletes.some(
      (a) =>
        a.athleteId !== editAthleteId &&
        a.username.toLowerCase() === cleanUser
    );
    if (existsInSystem || existsInOtherAthlete) {
      setSysUserError(
        t(
          `El usuario "${cleanUser}" ya está en uso.`,
          `Username "${cleanUser}" is already in use.`
        )
      );
      return;
    }

    logAndCommit(
      {
        ...state,
        athletes: state.athletes.map((a) =>
          a.athleteId === editAthleteId
            ? {
                ...a,
                username: cleanUser,
                password: cleanPass,
                category: editAthCategory,
                position: editAthPosition,
              }
            : a
        ),
      },
      "MODIFICACION",
      "Usuarios del Sistema",
      `Modificación de atleta estándar (${editAthleteId}) · usuario "${cleanUser}", grupo "${editAthCategory}", posición "${editAthPosition}".`
    );
    setEditAthleteId(null);
    setSysUserSuccess(
      t(
        `Usuario estándar "${cleanUser}" actualizado correctamente.`,
        `Standard user "${cleanUser}" updated successfully.`
      )
    );
  }

  function handleRequestDeleteAthleteUser(ath: AthleteProfile) {
    setSysUserError(null);
    setSysUserSuccess(null);
    setDeleteConfirmAth(ath);
    setDeleteAuthPassword("");
    setDeleteAuthError(null);
  }

  function handleConfirmDeleteAthleteUser(e: FormEvent) {
    e.preventDefault();
    if (!deleteConfirmAth) return;

    const actorPassword =
      currentUser?.password ??
      state.systemUsers.find((u) => u.username.toLowerCase() === "admin")
        ?.password ??
      "admin";

    if (deleteAuthPassword.trim() !== actorPassword.trim()) {
      setDeleteAuthError(
        t(
          "Clave incorrecta. No se autorizó la eliminación del atleta.",
          "Incorrect password. Athlete deletion was not authorized."
        )
      );
      return;
    }

    const athleteId = deleteConfirmAth.athleteId;
    const athleteName = deleteConfirmAth.fullName;
    const targetAppId = deleteConfirmAth.applicationId || `APP-${athleteId}`;

    if (editAthleteId === athleteId) setEditAthleteId(null);
    if (selectedAthleteId === athleteId) setSelectedAthleteId("");
    if (selectedEvalAppId === targetAppId) setSelectedEvalAppId("");
    if (formalizeAppId === targetAppId) setFormalizeAppId("");

    logAndCommit(
      {
        ...state,
        athletes: state.athletes.filter((a) => a.athleteId !== athleteId),
        applications: state.applications.filter(
          (app) => app.id !== targetAppId && app.trackingCode !== athleteId
        ),
        payments: state.payments.filter((p) => p.athleteId !== athleteId),
        paymentNotifications: state.paymentNotifications.filter(
          (n) => n.athleteId !== athleteId
        ),
        materialRequests: state.materialRequests.filter(
          (r) => r.athleteId !== athleteId
        ),
        attendanceRecords: state.attendanceRecords.filter(
          (r) => r.athleteId !== athleteId
        ),
      },
      "ELIMINACION",
      "Usuarios del Sistema",
      `Eliminación total autorizada con clave del atleta ${athleteName} (${athleteId}) y todos sus registros.`
    );

    setDeleteConfirmAth(null);
    setDeleteAuthPassword("");
    setDeleteAuthError(null);
    setSysUserSuccess(
      t(
        `Usuario estándar ${athleteName} (${athleteId}) y toda su información fueron eliminados del sistema.`,
        `Standard user ${athleteName} (${athleteId}) and all associated data were deleted from the system.`
      )
    );
  }

  const deviceLabel =
    deviceType === "mobile"
      ? t("Celular", "Mobile")
      : deviceType === "tablet"
      ? t("Tablet", "Tablet")
      : t("Computadora", "Desktop");

  function handleCoachFirstPasswordChange(e: FormEvent) {
    e.preventDefault();
    setCoachPassError(null);
    const p1 = coachNewPass.trim();
    const p2 = coachConfirmPass.trim();
    if (p1.length < 6) {
      setCoachPassError(
        t(
          "La nueva contraseña debe tener al menos 6 caracteres.",
          "New password must be at least 6 characters."
        )
      );
      return;
    }
    if (p1 === "123456") {
      setCoachPassError(
        t(
          "Debes elegir una clave distinta a la provisional (123456).",
          "You must choose a password different from the provisional one (123456)."
        )
      );
      return;
    }
    if (p1 !== p2) {
      setCoachPassError(
        t("Las contraseñas no coinciden.", "Passwords do not match.")
      );
      return;
    }

    const updatedUsers = state.systemUsers.map((u) =>
      u.username.toLowerCase() === (currentUser?.username ?? "").toLowerCase()
        ? { ...u, password: p1, mustChangePassword: false }
        : u
    );

    logAndCommit(
      { ...state, systemUsers: updatedUsers },
      "MODIFICACION",
      "Acceso al Sistema",
      `Cambio obligatorio de clave inicial completado por ${currentUser?.fullName ?? currentUser?.username}.`
    );
    setCoachNewPass("");
    setCoachConfirmPass("");
  }

  if (currentUser?.mustChangePassword) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-3xl border border-amber-400/40 bg-[#0D1322] p-7 space-y-5 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-block rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {t("Primer Ingreso · Administrador / Entrenador", "First Login · Admin / Coach")}
              </span>
              <h2 className="mt-3 text-xl font-extrabold text-white">
                {t("Cambio Obligatorio de Clave", "Mandatory Password Change")}
              </h2>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              {t("Salir", "Logout")}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {t(
              `Hola ${currentUser.fullName}, ingresaste con la clave provisional (123456). Por seguridad, debes crear tu propia contraseña personal antes de acceder al panel.`,
              `Hi ${currentUser.fullName}, you signed in with the provisional password (123456). For security, create your personal password before accessing the dashboard.`
            )}
          </p>

          <form onSubmit={handleCoachFirstPasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Nueva contraseña *", "New password *")}
              </label>
              <input
                type="password"
                required
                value={coachNewPass}
                onChange={(e) => setCoachNewPass(e.target.value)}
                placeholder={t("Mínimo 6 caracteres", "Minimum 6 characters")}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Confirmar nueva contraseña *", "Confirm new password *")}
              </label>
              <input
                type="password"
                required
                value={coachConfirmPass}
                onChange={(e) => setCoachConfirmPass(e.target.value)}
                placeholder={t("Repite tu nueva contraseña", "Repeat your new password")}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            {coachPassError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {coachPassError}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              {t("Guardar Nueva Clave y Entrar", "Save New Password & Enter")}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`mx-auto max-w-7xl space-y-6 ${
        isMobile ? "px-3 py-5" : isTablet ? "px-5 py-6" : "px-6 lg:px-8 py-8"
      }`}
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0D1322] p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400">
              {t(
                "Panel de Entrenador · SYNERGIA ALL STARS",
                "Coach Panel · SYNERGIA ALL STARS"
              )}
            </span>
            {currentUser && (
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/25">
                {currentUser.username} · {currentUser.role} · {t("Usuario Administrador", "Admin User")}
              </span>
            )}
            <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-300 border border-white/10">
              {t("Pantalla:", "Screen:")} {deviceLabel}
            </span>
          </div>
          <h1 className="mt-1 text-xl sm:text-2xl font-extrabold text-white">
            {t("Sistema de Gestión Deportiva", "Sports Management System")}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {newApplicantsCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab("inscripcion")}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-bold text-amber-200 animate-pulse cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              {t(
                `Aviso: ${newApplicantsCount} aspirante(s) nuevo(s)`,
                `Notice: ${newApplicantsCount} new applicant(s)`
              )}
            </button>
          )}
          {pendingPaymentsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const firstPending = state.payments.find((p) => p.status === "pendiente");
                setSelectedPendingPaymentId(firstPending?.id ?? null);
                setPendingPaymentsModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-500/30 to-amber-400/25 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-emerald-500/25 animate-pulse hover:scale-[1.02] transition-transform cursor-pointer"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              🔔 {t(
                `¡Pago por Confirmar! (${pendingPaymentsCount})`,
                `Payment to Confirm! (${pendingPaymentsCount})`
              )}
            </button>
          )}
          {pendingRequestsCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab("solicitudes")}
              className="inline-flex items-center gap-2 rounded-xl border border-[#9D5BB8]/50 bg-[#7E3D97]/25 px-3.5 py-2 text-xs font-bold text-purple-200 animate-pulse cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-[#B575CF]" />
              {t(
                `Aviso: ${pendingRequestsCount} solicitud(es) de material`,
                `Notice: ${pendingRequestsCount} material request(s)`
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
          >
            {t("Cerrar Sesión", "Sign Out")}
          </button>
        </div>
      </div>

      {/* Menú Principal estilo Mosaico Metro (o barra compacta cuando hay un módulo abierto) */}
      {activeTab === "menu" ? (
        <section className={isCoachOnly ? "mx-auto max-w-3xl space-y-5 py-4" : "space-y-4"}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-300">
              {t("Módulos del Sistema", "System Modules")}
            </h2>
            <span className="text-xs text-slate-400">
              {t("Selecciona un mosaico para abrir", "Select a tile to open")}
            </span>
          </div>

          <div
            className={
              isCoachOnly
                ? "grid grid-cols-1 sm:grid-cols-2 gap-4 auto-rows-[148px]"
                : "grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 auto-rows-[132px] sm:auto-rows-[148px]"
            }
          >
            {/* 1. INSCRIPCION (Wide Tile) */}
            {!isCoachOnly && (
            <button
              type="button"
              onClick={() => setActiveTab("inscripcion")}
              className="col-span-2 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#4CE4D4]/30 bg-gradient-to-br from-[#008C7E] to-[#005F56] p-4 sm:p-5 text-left shadow-lg transition-all duration-200 hover:scale-[1.015] hover:border-[#4CE4D4] cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-9 w-9 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM3 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 019.374 21c-2.331 0-4.512-.645-6.374-1.766z" />
                </svg>
                <span className="rounded-lg bg-black/25 px-2.5 py-1 text-xs font-extrabold text-white">
                  {pendingApplications.length} {t("total", "total")}
                  {newApplicantsCount > 0 ? ` · ${newApplicantsCount} ${t("nuevo(s)", "new")}` : ""}
                </span>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  {t("INSCRIPCION", "REGISTRATION")}
                </p>
                <p className="text-[11px] text-teal-100/85">
                  {t("Aspirantes, citas y formalización", "Applicants, appointments & onboarding")}
                </p>
              </div>
            </button>
            )}

            {/* 2. FORMULARIOS */}
            <button
              type="button"
              onClick={() => setActiveTab("formularios")}
              className="col-span-1 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#B575CF]/35 bg-gradient-to-br from-[#6B2D83] to-[#4A1C5C] p-4 text-left shadow-lg transition-all duration-200 hover:scale-[1.02] hover:border-[#D49AEB] cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-8 w-8 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
                </svg>
                <span className="rounded-lg bg-black/25 px-2 py-0.5 text-xs font-extrabold text-white">
                  {state.forms.length}
                </span>
              </div>
              <div>
                <p className="text-sm sm:text-base font-extrabold text-white">
                  {t("Formularios", "Forms")}
                </p>
                <p className="text-[11px] text-purple-100/80 truncate">
                  {t("Criterios y ponderación", "Criteria & weights")}
                </p>
              </div>
            </button>

            {/* 3. EVALUACIÓN Y PDF */}
            <button
              type="button"
              onClick={() => setActiveTab("evaluacion")}
              className="col-span-1 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-sky-400/35 bg-gradient-to-br from-sky-700 to-indigo-900 p-4 text-left shadow-lg transition-all duration-200 hover:scale-[1.02] hover:border-sky-300 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-8 w-8 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
                <span className="rounded-lg bg-black/25 px-2 py-0.5 text-[10px] font-extrabold text-sky-100">
                  PDF
                </span>
              </div>
              <div>
                <p className="text-sm sm:text-base font-extrabold text-white">
                  {t("Evaluación y PDF", "Evaluation & PDF")}
                </p>
                <p className="text-[11px] text-sky-100/80 truncate">
                  {t("Calificar y exportar", "Score & export")}
                </p>
              </div>
            </button>

            {/* 4. CONTABILIDAD Y PAGOS (Wide Tile) */}
            {!isCoachOnly && (
            <button
              type="button"
              onClick={() => setActiveTab("contabilidad")}
              className="col-span-2 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-emerald-400/35 bg-gradient-to-br from-emerald-700 to-emerald-950 p-4 sm:p-5 text-left shadow-lg transition-all duration-200 hover:scale-[1.015] hover:border-emerald-300 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-9 w-9 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="text-right">
                  <span className="block text-base sm:text-lg font-black text-white">
                    ${totalApprovedMonth.toFixed(2)}
                  </span>
                  {pendingPaymentsCount > 0 && (
                    <span className="inline-block rounded-md bg-amber-400/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                      {pendingPaymentsCount} {t("por verificar", "to verify")}
                    </span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-white">
                  {t("Contabilidad y Pagos", "Accounting & Payments")}
                </p>
                <p className="text-[11px] text-emerald-100/80">
                  {t("Verificar transferencias, pago móvil y efectivo", "Verify transfers, mobile pay & cash")}
                </p>
              </div>
            </button>
            )}

            {/* 5. PERFIL DEL ATLETA */}
            <button
              type="button"
              onClick={() => setActiveTab("perfil")}
              className="col-span-1 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-violet-400/35 bg-gradient-to-br from-[#5B21B6] to-[#3B0764] p-4 text-left shadow-lg transition-all duration-200 hover:scale-[1.02] hover:border-violet-300 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-8 w-8 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z" />
                </svg>
                <span className="rounded-lg bg-black/25 px-2 py-0.5 text-xs font-extrabold text-white">
                  {state.athletes.length}
                </span>
              </div>
              <div>
                <p className="text-sm sm:text-base font-extrabold text-white">
                  {t("Perfil del Atleta", "Athlete Profile")}
                </p>
                <p className="text-[11px] text-violet-100/80 truncate">
                  {t("Fichas y carnets", "Profiles & ID cards")}
                </p>
              </div>
            </button>

            {/* 6. MOROSOS Y AVISOS */}
            {!isCoachOnly && (
            <>
            <button
              type="button"
              onClick={() => setActiveTab("morosos")}
              className="col-span-1 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-rose-400/35 bg-gradient-to-br from-rose-700 to-rose-950 p-4 text-left shadow-lg transition-all duration-200 hover:scale-[1.02] hover:border-rose-300 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-8 w-8 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                </svg>
                <span className="rounded-lg bg-black/25 px-2 py-0.5 text-xs font-extrabold text-white">
                  {defaultersList.length}
                </span>
              </div>
              <div>
                <p className="text-sm sm:text-base font-extrabold text-white">
                  {t("Morosos y Avisos", "Overdue & Notices")}
                </p>
                <p className="text-[11px] text-rose-100/80 truncate">
                  {t("Cobro hasta el 15", "Due by the 15th")}
                </p>
              </div>
            </button>

            {/* 7. SOLICITUDES DE ATLETAS (Wide Tile) */}
            <button
              type="button"
              onClick={() => setActiveTab("solicitudes")}
              className="col-span-2 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-amber-400/35 bg-gradient-to-r from-[#7E3D97]/90 via-[#381B4C] to-[#0F4C5C] p-4 sm:p-5 text-left shadow-lg transition-all duration-200 hover:scale-[1.015] hover:border-amber-300 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-9 w-9 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                </svg>
                <span className="rounded-lg bg-black/30 px-3 py-1 text-xs font-extrabold text-amber-200">
                  {pendingRequestsCount} {t("pendiente(s)", "pending")} · {state.materialRequests.length} {t("total", "total")}
                </span>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-white">
                  {t("Solicitudes de Atletas", "Athlete Material Requests")}
                </p>
                <p className="text-[11px] text-slate-200/85">
                  {t("Uniformes, zapatos, lazos y materiales de entrenamiento", "Uniforms, shoes, bows & training materials")}
                </p>
              </div>
            </button>

            {/* 8. EVENTOS DEL CALENDARIO PÚBLICO (Wide Tile) */}
            <button
              type="button"
              onClick={() => setActiveTab("eventos")}
              className="col-span-2 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#4CE4D4]/35 bg-gradient-to-r from-[#0F4C5C] via-[#0D3B4C] to-[#7E3D97]/85 p-4 sm:p-5 text-left shadow-lg transition-all duration-200 hover:scale-[1.015] hover:border-[#4CE4D4] cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-9 w-9 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                </svg>
                <span className="rounded-lg bg-black/30 px-3 py-1 text-xs font-extrabold text-[#4CE4D4]">
                  {state.events.length} {t("publicado(s)", "published")}
                </span>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-white">
                  {t("Configurar Eventos", "Manage Events")}
                </p>
                <p className="text-[11px] text-slate-200/85">
                  {t("Calendario público, día, hora, descripción y flyers", "Public calendar, date, time, description & flyers")}
                </p>
              </div>
            </button>
            </>
            )}
            {/* 9. CONTROL DE ASISTENCIA QR / CARNET (Wide Tile) */}
            <button
              type="button"
              onClick={() => setActiveTab("asistencia")}
              className={`${isCoachOnly ? "col-span-1" : "col-span-2"} group relative flex flex-col justify-between overflow-hidden rounded-xl border border-emerald-400/40 bg-gradient-to-r from-[#065F46] via-[#0F766E] to-[#4A1C5C] p-4 sm:p-5 text-left shadow-lg transition-all duration-200 hover:scale-[1.015] hover:border-[#4CE4D4] cursor-pointer`}
            >
              <div className="flex items-start justify-between">
                <svg className="h-9 w-9 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 6.75h.75v.75h-.75v-.75zM6.75 16.5h.75v.75h-.75v-.75zM16.5 6.75h.75v.75h-.75v-.75zM13.5 13.5h.75v.75h-.75v-.75zM13.5 19.5h.75v.75h-.75v-.75zM19.5 13.5h.75v.75h-.75v-.75zM19.5 19.5h.75v.75h-.75v-.75zM16.5 16.5h.75v.75h-.75v-.75z" />
                </svg>
                <span className="rounded-lg bg-black/30 px-3 py-1 text-xs font-extrabold text-emerald-200">
                  {state.attendanceRecords.length} {t("registrada(s)", "recorded")}
                </span>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-white">
                  {t("Control de Asistencia (QR y Carnet)", "Attendance Control (QR & ID Card)")}
                </p>
                <p className="text-[11px] text-slate-200/85">
                  {t("Escanear QR con cámara · Rechazo automático a morosos y suspendidos", "Scan QR with camera · Auto-reject overdue & suspended athletes")}
                </p>
              </div>
            </button>

            {/* 10. ESTADÍSTICAS Y MÉTRICAS DE LA PÁGINA (Wide Tile) */}
            {!isCoachOnly && (
            <button
              type="button"
              onClick={() => setActiveTab("metricas")}
              className="col-span-2 group relative flex flex-col justify-between overflow-hidden rounded-xl border border-indigo-400/40 bg-gradient-to-r from-indigo-800 via-[#381B4C] to-[#0D3B4C] p-4 sm:p-5 text-left shadow-lg transition-all duration-200 hover:scale-[1.015] hover:border-indigo-300 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <svg className="h-9 w-9 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
                </svg>
                <span className="rounded-lg bg-black/30 px-3 py-1 text-xs font-extrabold text-indigo-200">
                  {analytics.totalVisits} {t("visita(s)", "visits")}
                </span>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-white">
                  {t("Estadísticas y Métricas Web", "Web Analytics & Metrics")}
                </p>
                <p className="text-[11px] text-slate-200/85">
                  {t("Visitas totales, duración promedio, contenido más visto y países", "Total visits, avg duration, top content & countries")}
                </p>
              </div>
            </button>
            )}
          </div>

          {!isCoachOnly && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {/* 11. GESTIÓN DE USUARIOS ADMINISTRADORES Y ENTRENADORES */}
            <button
              type="button"
              onClick={() => setActiveTab("usuarios")}
              className="group flex items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-amber-400/40 bg-gradient-to-r from-[#381B4C] via-[#0B1528] to-[#065F46] px-3.5 py-2.5 sm:px-4 sm:py-3 text-left shadow-lg transition-all duration-200 hover:scale-[1.01] hover:border-amber-300 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <svg className="h-6 w-6 shrink-0 text-white/95" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
                </svg>
                <div className="min-w-0">
                  <p className="truncate text-xs sm:text-sm font-extrabold text-white">
                    {t("Usuarios Admin y Entrenadores", "Admin & Coach Users")}
                  </p>
                  <p className="hidden sm:block truncate text-[11px] text-slate-200/80">
                    {t("Cuentas con acceso a configuración y módulos", "Accounts with access to settings & modules")}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-black/30 px-2 py-0.5 text-[11px] font-extrabold text-amber-200">
                {state.systemUsers.length} · {state.athletes.length}
                {pendingDropRequests.length > 0 ? ` · ${pendingDropRequests.length} baja` : ""}
              </span>
            </button>

            {/* 12. AUDITORÍA Y LOGS DEL SISTEMA */}
            <button
              type="button"
              onClick={() => setActiveTab("auditoria")}
              className="group flex items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-cyan-400/35 bg-gradient-to-r from-[#0B172A] via-[#131B2E] to-[#1E1B4B] px-3.5 py-2.5 sm:px-4 sm:py-3 text-left shadow-lg transition-all duration-200 hover:scale-[1.01] hover:border-cyan-300 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <svg className="h-6 w-6 shrink-0 text-cyan-300" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
                </svg>
                <div className="min-w-0">
                  <p className="truncate text-xs sm:text-sm font-extrabold text-white">
                    {t("Auditoría y Logs", "Audit & Logs")}
                  </p>
                  <p className="hidden sm:block truncate text-[11px] text-slate-200/80">
                    {t("Historial de acciones por usuario", "User action history")}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-black/30 px-2 py-0.5 text-[11px] font-extrabold text-cyan-200">
                {(state.auditLogs ?? []).length}
              </span>
            </button>

            {/* 13. CARNET DE ENTRENADORES */}
            <button
              type="button"
              onClick={() => setActiveTab("carnet_entrenadores")}
              className="group flex items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-purple-400/40 bg-gradient-to-r from-[#4A1C5C] via-[#1B1538] to-[#0B3B4C] px-3.5 py-2.5 sm:px-4 sm:py-3 text-left shadow-lg transition-all duration-200 hover:scale-[1.01] hover:border-purple-300 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <svg className="h-6 w-6 shrink-0 text-purple-200" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z" />
                </svg>
                <div className="min-w-0">
                  <p className="truncate text-xs sm:text-sm font-extrabold text-white">
                    {t("Carnet de Entrenadores", "Coach ID Cards")}
                  </p>
                  <p className="hidden sm:block truncate text-[11px] text-slate-200/80">
                    {t("Configurar e imprimir carnets", "Configure & print ID cards")}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-black/30 px-2 py-0.5 text-[11px] font-extrabold text-purple-200">
                {(state.coachCarnets ?? []).length}
              </span>
            </button>
          </div>
          )}
        </section>
      ) : (
        <div
          className={`gap-2 border-b border-white/10 pb-3 ${
            isMobile ? "grid grid-cols-2" : "flex flex-wrap items-center"
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab("menu")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#9D5BB8]/60 bg-[#7E3D97]/30 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold text-purple-100 hover:bg-[#7E3D97]/50 transition-all cursor-pointer"
          >
            ← {t("Menú", "Menu")}
          </button>
          {(
            [
              {
                key: "inscripcion",
                label: t("INSCRIPCION", "REGISTRATION"),
                badge: newApplicantsCount,
              },
              {
                key: "formularios",
                label: t("Formularios", "Forms"),
                badge: state.forms.length,
              },
              {
                key: "evaluacion",
                label: t("Evaluación y PDF", "Evaluation & PDF"),
                badge: 0,
              },
              {
                key: "perfil",
                label: t("Perfil del Atleta", "Athlete Profile"),
                badge: state.athletes.length,
              },
              {
                key: "contabilidad",
                label: t("Contabilidad y Pagos", "Accounting & Payments"),
                badge: pendingPaymentsCount,
              },
              {
                key: "morosos",
                label: t("Morosos y Avisos", "Overdue & Notices"),
                badge: defaultersList.length,
              },
              {
                key: "solicitudes",
                label: t("Solicitudes de Atletas", "Athlete Requests"),
                badge: pendingRequestsCount,
              },
              {
                key: "eventos",
                label: t("Eventos", "Events"),
                badge: state.events.length,
              },
              {
                key: "asistencia",
                label: t("Asistencia QR", "QR Attendance"),
                badge: state.attendanceRecords.length,
              },
              {
                key: "metricas",
                label: t("Métricas", "Analytics"),
                badge: analytics.totalVisits,
              },
              {
                key: "usuarios",
                label: t("Usuarios Admin", "Admin Users"),
                badge: state.systemUsers.length,
              },
              {
                key: "auditoria",
                label: t("Auditoría / Logs", "Audit Logs"),
                badge: (state.auditLogs ?? []).length,
              },
              {
                key: "carnet_entrenadores",
                label: t("Carnet Entrenadores", "Coach ID Cards"),
                badge: (state.coachCarnets ?? []).length,
              },
            ] as const
          )
            .filter(
              (tab) =>
                !isCoachOnly ||
                ["formularios", "evaluacion", "perfil", "asistencia"].includes(
                  tab.key
                )
            )
            .map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === tab.key
                  ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20"
                  : "bg-[#0D1322] text-slate-300 border border-white/10 hover:text-white"
              }`}
            >
              {tab.label}
              {tab.badge > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    activeTab === tab.key
                      ? "bg-slate-950/20 text-slate-950"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* TAB 1: INSCRIPCION */}
      {activeTab === "inscripcion" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-white">
                Módulo INSCRIPCION · Aspirantes y Citas
              </h2>
              <p className="text-sm text-slate-400">
                Asigna citas de prueba, selecciona el formulario de evaluación,
                elimina inasistentes o formaliza atletas.
              </p>
            </div>
          </div>

          {lastCitaWa && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-emerald-400/45 bg-emerald-500/15 p-4 text-xs text-emerald-100">
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-emerald-300">
                  {t(
                    `Cita asignada · Aviso WhatsApp listo para ${lastCitaWa.athleteName}`,
                    `Appointment scheduled · WhatsApp notice ready for ${lastCitaWa.athleteName}`
                  )}
                </p>
                <p className="text-slate-200">
                  {t("Teléfono registrado en INSCRIBETE:", "Phone from registration:")}{" "}
                  <strong className="font-mono">{lastCitaWa.phoneDisplay}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={lastCitaWa.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
                >
                  📲 {t("Enviar Cita por WhatsApp", "Send Appointment via WhatsApp")}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lastCitaWa.message);
                  }}
                  className="rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  {t("Copiar Mensaje", "Copy Message")}
                </button>
                <button
                  type="button"
                  onClick={() => setLastCitaWa(null)}
                  className="rounded-xl px-2.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {pendingApplications.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-10 text-center text-slate-400">
              No hay solicitudes de inscripción pendientes. Cuando un
              aspirante llene el formulario en <strong>INSCRIBETE</strong>,
              aparecerá aquí con un aviso; una vez formalizado, pasará a{" "}
              <strong>Perfil del Atleta</strong>.
            </div>
          ) : (
            <div className="grid gap-4">
              {pendingApplications.map((app) => (
                <div
                  key={app.id}
                  className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-300">
                        {app.trackingCode}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          app.status === "nuevo"
                            ? "bg-amber-400/20 text-amber-300 border border-amber-400/30"
                            : app.status === "cita_asignada"
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                            : app.status === "evaluado"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                        }`}
                      >
                        {app.status.replace("_", " ")}
                      </span>
                      <span className="text-xs text-slate-400">
                        Edad: {app.age} años
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-white">
                      {app.fullName}
                    </h3>
                    <p className="text-xs text-slate-300">
                      Doc: {app.documentId} · Tel: {app.phone} · {app.email}
                    </p>
                    {app.isMinor && app.repName && (
                      <p className="text-xs text-emerald-300">
                        Representante: {app.repName} ({app.repRelationship}) ·
                        Doc: {app.repDocumentId}
                      </p>
                    )}
                    {app.appointmentDate && (
                      <p className="text-xs text-cyan-300 font-medium">
                        Cita asignada: {app.appointmentDate} a las{" "}
                        {app.appointmentTime || "por confirmar"}
                      </p>
                    )}
                    {app.evaluation && (
                      <p className="text-xs text-amber-300 font-semibold">
                        Evaluación: {app.evaluation.totalScore} /{" "}
                        {app.evaluation.maxScore} pts
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {app.status !== "formalizado" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                            const nowTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                            setCitaAppId(app.id);
                            setCitaDate(app.appointmentDate || todayStr);
                            setCitaTime(app.appointmentTime || nowTimeStr);
                            setCitaCategory(
                              app.assignedCategory || CHEER_CATEGORIES[0]
                            );
                            setCitaFormId(
                              app.assignedFormId ?? state.forms[0]?.id ?? ""
                            );
                          }}
                          className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                        >
                          Asignar Cita / Form
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGoToEvaluation(app)}
                          className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          Evaluar Atleta
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFormalizeAppId(app.id);
                            setFormalizeCategory(
                              app.evaluation?.category ?? CHEER_CATEGORIES[0]
                            );
                          }}
                          className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                        >
                          Formalizar Inscripción
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteApplication(app.id)}
                          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                        >
                          Eliminar (No asistió)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FORMULARIOS */}
      {activeTab === "formularios" && (
        <div className={isCoachOnly ? "grid gap-8" : "grid gap-8 lg:grid-cols-2"}>
          {/* Creador de formulario */}
          {!isCoachOnly && (
          <form
            onSubmit={handleSaveFormTemplate}
            className="rounded-2xl border border-white/10 bg-[#0D1322] p-6 space-y-5"
          >
            <div>
              <h2 className="text-xl font-bold text-white">
                {editingFormId
                  ? t("Editar Formulario de Evaluación", "Edit Evaluation Form")
                  : t("Crear Formulario de Evaluación", "Create Evaluation Form")}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Agrega actividades con su descripción y ponderación, y clasifica
                el formulario por grupo.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-200">
                Nombre del formulario *
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ej. Prueba Técnica Junior 2026"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-200">
                Clasificar por Grupo *
              </label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              >
                {CHEER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#070B14]/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">
                  Actividades ({draftActivities.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowActivityModal(true)}
                  className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  + Agregar descripción
                </button>
              </div>

              {draftActivities.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Haz clic en &ldquo;Agregar descripción&rdquo; para añadir
                  actividades y ponderaciones.
                </p>
              ) : (
                <ul className="space-y-2">
                  {draftActivities.map((act, idx) => (
                    <li
                      key={act.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0D1322] px-3 py-2 text-xs"
                    >
                      <span className="text-slate-200">
                        {idx + 1}. {act.description}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-emerald-300">
                          {act.weight} pts
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftActivities((prev) =>
                              prev.filter((a) => a.id !== act.id)
                            )
                          }
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {editingFormId && (
                <button
                  type="button"
                  onClick={handleCancelEditForm}
                  className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
                >
                  {t("Cancelar Edición", "Cancel Edit")}
                </button>
              )}
              <button
                type="submit"
                disabled={draftActivities.length === 0}
                className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                {editingFormId
                  ? t("Actualizar Formulario", "Update Form")
                  : t("Guardar Formulario", "Save Form")}
              </button>
            </div>
          </form>

          )}

          {/* Lista de formularios guardados / predeterminados */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-white">
              Formularios Disponibles
            </h2>
            {isCoachOnly && (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                Modo solo lectura: como Entrenador puedes consultar los formularios creados, pero no crearlos ni modificarlos.
              </div>
            )}
            {state.forms.map((form) => (
              <div
                key={form.id}
                className={`rounded-2xl border p-5 space-y-3 ${
                  editingFormId === form.id
                    ? "border-emerald-400/60 bg-emerald-500/5"
                    : "border-white/10 bg-[#0D1322]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-white">{form.name}</h3>
                    <p className="text-xs text-amber-300">{form.category}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {form.isDefault && (
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                        Predeterminado
                      </span>
                    )}
                    {!isCoachOnly && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartEditForm(form)}
                          className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          {t("Editar", "Edit")}
                        </button>
                        {state.forms.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFormTemplate(form.id)}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            {t("Eliminar", "Delete")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-300">
                  {form.activities.map((act) => (
                    <li
                      key={act.id}
                      className="flex justify-between border-b border-white/5 pb-1"
                    >
                      <span>✓ {act.description}</span>
                      <span className="font-semibold text-emerald-300">
                        {act.weight} pts
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: EVALUACIÓN Y PDF */}
      {activeTab === "evaluacion" && (
        <div className="space-y-6">
          {/* Llamar al atleta por nombre */}
          <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-4">
            <h2 className="text-lg font-bold text-white">
              Llamar Atleta a Prueba
            </h2>
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {t("Filtrar por Grupo", "Filter by Group")}
                </label>
                <select
                  value={evalGroupFilter}
                  onChange={(e) => setEvalGroupFilter(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                >
                  <option value="TODAS">
                    {t("Todos los grupos", "All groups")}
                  </option>
                  {Array.from(
                    new Set([
                      ...CHEER_CATEGORIES,
                      ...state.athletes.map((a) => a.category).filter(Boolean),
                    ])
                  )
                    .filter((cat) => !coachAllowedGroups || coachAllowedGroups.includes(cat))
                    .map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                </select>
              </div>
              <input
                type="text"
                value={evalSearch}
                onChange={(e) => setEvalSearch(e.target.value)}
                placeholder="Buscar nombre del atleta..."
                className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div className="space-y-4 max-h-[480px] overflow-y-auto pr-1">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  {t("Aspirantes por Evaluar", "Pending Applicants")}
                </p>
                {filteredEvalApps.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No hay aspirantes pendientes por evaluar.
                  </p>
                ) : (
                  filteredEvalApps.map((app) => {
                    const hasEval = Boolean(
                      app.evaluation ||
                        (app.evaluationHistory && app.evaluationHistory.length > 0)
                    );
                    return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => handleSelectEvalAthlete(app.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                        selectedEvalAppId === app.id
                          ? "border-emerald-400 bg-emerald-500/10"
                          : "border-white/10 bg-[#070B14]/60 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-white truncate">
                          {app.fullName}
                        </p>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            hasEval
                              ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-300"
                              : "border-rose-400/40 bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              hasEval ? "bg-emerald-400" : "bg-rose-400"
                            }`}
                          />
                          {hasEval
                            ? t("Evaluado", "Evaluated")
                            : t("Sin prueba", "Not tested")}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {app.trackingCode} · {app.age} años
                      </p>
                    </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-white/10 pt-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                  {t(
                    "Atletas Registrados (Re-evaluación / Ascenso)",
                    "Registered Athletes (Re-evaluation / Promotion)"
                  )}
                </p>
                {filteredRegisteredForEval.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {t(
                      "No hay atletas registrados que coincidan.",
                      "No matching registered athletes."
                    )}
                  </p>
                ) : (
                  filteredRegisteredForEval.map((ath) => {
                    const isSelected =
                      selectedEvalAppId === ath.applicationId ||
                      selectedEvalAppId === `APP-${ath.athleteId}`;
                    const linkedApp = state.applications.find(
                      (ap) =>
                        ap.id === ath.applicationId ||
                        ap.id === `APP-${ath.athleteId}`
                    );
                    const hasEval = Boolean(
                      linkedApp?.evaluation ||
                        (linkedApp?.evaluationHistory &&
                          linkedApp.evaluationHistory.length > 0)
                    );
                    return (
                      <button
                        key={ath.athleteId}
                        type="button"
                        onClick={() => handleSelectRegisteredAthleteForEval(ath)}
                        className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                          isSelected
                            ? "border-purple-400 bg-purple-500/15"
                            : "border-white/10 bg-[#070B14]/60 hover:border-purple-400/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-white truncate">
                            {ath.fullName}
                          </p>
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              hasEval
                                ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-300"
                                : "border-rose-400/40 bg-rose-500/20 text-rose-300"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                hasEval ? "bg-emerald-400" : "bg-rose-400"
                              }`}
                            />
                            {hasEval
                              ? t("Evaluado", "Evaluated")
                              : t("Sin prueba", "Not tested")}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {ath.athleteId} · {ath.category} · {ath.age} años
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Ventana Flotante: Formulario con Check Marks */}
          {currentEvalApp && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
              onClick={() => setSelectedEvalAppId("")}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0D1322] p-6 space-y-5 shadow-2xl"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase text-emerald-400">
                      Evaluando a:
                    </span>
                    <h2 className="text-xl font-extrabold text-white">
                      {currentEvalApp.fullName}
                    </h2>
                    {currentEvalApp.status === "formalizado" && (
                      <span className="mt-1 inline-block rounded-full bg-purple-500/20 border border-purple-400/35 px-2.5 py-0.5 text-[10px] font-bold text-purple-200">
                        {t(
                          "Atleta Registrado · Re-evaluación de Grupo / Nivel",
                          "Registered Athlete · Group / Level Re-evaluation"
                        )}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={evalFormId}
                      onChange={(e) => handleChangeEvalForm(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                    >
                      {state.forms.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleStartNewAdditionalEval}
                      className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      + {t("Nueva Prueba", "New Test")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedEvalAppId("")}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-xs font-bold text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                      aria-label={t("Cerrar ventana", "Close window")}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {evalItems.map((item) => (
                    <div
                      key={item.activityId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14]/70 p-4"
                    >
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={() => toggleActivityCheck(item.activityId)}
                          className="h-5 w-5 accent-emerald-500 rounded cursor-pointer"
                        />
                        <span className="text-sm font-medium text-white">
                          {item.description}
                        </span>
                      </label>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={item.weight}
                          value={item.score}
                          onChange={(e) =>
                            updateActivityScore(item.activityId, e.target.value)
                          }
                          className="w-20 rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-right text-sm font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                        />
                        <span className="text-xs text-slate-400">
                          / {item.weight} pts
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Observaciones del entrenador (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={evalNotes}
                    onChange={(e) => setEvalNotes(e.target.value)}
                    placeholder="Comentarios técnicos sobre el desempeño en la prueba..."
                    className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
                  <div className="text-sm font-bold text-white">
                    Total:{" "}
                    <span className="text-emerald-400 text-lg">
                      {evalItems.reduce((s, i) => s + i.score, 0)}
                    </span>{" "}
                    / {evalItems.reduce((s, i) => s + i.weight, 0)} pts
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={handleSaveEvaluation}
                      className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      Guardar
                    </button>

                    {currentEvalApp.evaluation && (
                      <>
                        <button
                          type="button"
                          onClick={() => generateEvaluationPdf(currentEvalApp)}
                          className="rounded-xl border border-amber-400/50 bg-amber-400/15 px-4 py-2.5 text-sm font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                        >
                          Generar Reporte PDF
                        </button>
                        {currentEvalApp.status !== "formalizado" && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormalizeAppId(currentEvalApp.id);
                              setFormalizeCategory(
                                currentEvalApp.evaluation?.category ??
                                  CHEER_CATEGORIES[0]
                              );
                            }}
                            className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                          >
                            Finiquitar Inscripción
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {currentEvalApp.status === "formalizado" && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3.5">
                    <div className="space-y-1 flex-1">
                      <p className="text-xs font-bold text-purple-200">
                        {t(
                          "Ascenso / Cambio de Grupo o Nivel",
                          "Group / Level Promotion"
                        )}
                      </p>
                      <select
                        value={promoteCategory}
                        onChange={(e) => setPromoteCategory(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-purple-400 focus:outline-none"
                      >
                        {CHEER_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handlePromoteAthleteCategory}
                      className="shrink-0 rounded-xl bg-purple-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-purple-400 cursor-pointer"
                    >
                      {t("Actualizar Grupo", "Update Group")}
                    </button>
                  </div>
                )}

                {(() => {
                  const evalList =
                    currentEvalApp.evaluationHistory &&
                    currentEvalApp.evaluationHistory.length > 0
                      ? currentEvalApp.evaluationHistory
                      : currentEvalApp.evaluation
                      ? [currentEvalApp.evaluation]
                      : [];
                  if (evalList.length === 0) return null;
                  return (
                    <div className="rounded-xl border border-white/10 bg-[#070B14]/70 p-4 space-y-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        {t(
                          `Historial de Pruebas y Evaluaciones (${evalList.length})`,
                          `Evaluation & Test History (${evalList.length})`
                        )}
                      </p>
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {evalList.map((pastEval, idx) => (
                          <div
                            key={`${pastEval.evaluatedAt}-${idx}`}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0D1322] p-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate">
                                {pastEval.formName}{" "}
                                <span className="font-mono text-emerald-300">
                                  ({pastEval.totalScore}/{pastEval.maxScore} pts)
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {new Date(pastEval.evaluatedAt).toLocaleString("es-VE")} ·{" "}
                                {pastEval.category}
                              </p>
                              {pastEval.coachNotes && (
                                <p className="text-[11px] text-slate-300 italic mt-0.5 truncate">
                                  &ldquo;{pastEval.coachNotes}&rdquo;
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  generateEvaluationPdf({
                                    ...currentEvalApp,
                                    evaluation: pastEval,
                                  })
                                }
                                className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                              >
                                {t("Generar PDF", "Generate PDF")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteEvalTarget({
                                    appId: currentEvalApp.id,
                                    evalIndex: idx,
                                    formName: pastEval.formName,
                                    evaluatedAt: pastEval.evaluatedAt,
                                  });
                                  setDeleteEvalPassword("");
                                  setDeleteEvalError(null);
                                }}
                                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                              >
                                {t("Eliminar", "Delete")}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {evalSavedMsg && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    {evalSavedMsg}
                  </div>
                )}

                {deleteEvalTarget && (
                  <div
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
                    onClick={() => setDeleteEvalTarget(null)}
                  >
                    <form
                      onSubmit={handleConfirmDeleteEvaluation}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0D1322] p-6 space-y-4 shadow-2xl"
                    >
                      <div>
                        <h3 className="text-lg font-extrabold text-white">
                          {t("Eliminar Prueba Duplicada", "Delete Duplicate Test")}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          {t(
                            `Ingresa tu clave de usuario para eliminar "${deleteEvalTarget.formName}" del historial.`,
                            `Enter your user password to delete "${deleteEvalTarget.formName}" from history.`
                          )}
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          {t("Clave del usuario *", "User password *")}
                        </label>
                        <input
                          type="password"
                          required
                          value={deleteEvalPassword}
                          onChange={(e) => setDeleteEvalPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
                        />
                      </div>

                      {deleteEvalError && (
                        <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 p-3 text-xs text-rose-200">
                          {deleteEvalError}
                        </div>
                      )}

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setDeleteEvalTarget(null)}
                          className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
                        >
                          {t("Cancelar", "Cancel")}
                        </button>
                        <button
                          type="submit"
                          className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
                        >
                          {t("Confirmar Eliminación", "Confirm Deletion")}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PERFIL DEL ATLETA Y REPORTES POR GRUPO */}
      {activeTab === "perfil" && (() => {
        const filteredAthletes = state.athletes.filter((a) => {
          if (coachAllowedGroups && !coachAllowedGroups.includes(a.category)) {
            return false;
          }
          const matchCat =
            athleteCategoryFilter === "TODAS" ||
            a.category === athleteCategoryFilter;
          const q = athleteNameSearch.trim().toLowerCase();
          const matchName =
            !q ||
            a.fullName.toLowerCase().includes(q) ||
            a.athleteId.toLowerCase().includes(q) ||
            (a.documentId || "").toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q) ||
            (a.phone || "").toLowerCase().includes(q) ||
            (a.repPhone || "").toLowerCase().includes(q);
          const ageTrim = athleteAgeFilter.trim();
          const matchAge = !ageTrim || String(a.age) === ageTrim;
          return matchCat && matchName && matchAge;
        });
        const baseScopeLabel =
          athleteCategoryFilter === "TODAS"
            ? t("Toda la Escuela (General)", "Entire Academy (General)")
            : `${t("Grupo", "Group")}: ${athleteCategoryFilter}`;
        const activeExtras: string[] = [];
        if (athleteNameSearch.trim()) {
          activeExtras.push(`${t("Búsqueda", "Search")}: "${athleteNameSearch.trim()}"`);
        }
        if (athleteAgeFilter.trim()) {
          activeExtras.push(`${t("Edad", "Age")}: ${athleteAgeFilter.trim()}`);
        }
        const categoryLabel =
          activeExtras.length > 0
            ? `${baseScopeLabel} · ${activeExtras.join(" · ")}`
            : baseScopeLabel;

        return (
        <div className="space-y-6">
          {lastFormalizedWa && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-emerald-400/45 bg-emerald-500/15 p-4 text-xs text-emerald-100">
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-emerald-300">
                  {t(
                    `Inscripción formalizada · Aviso WhatsApp listo para ${lastFormalizedWa.athleteName}`,
                    `Registration formalized · WhatsApp notice ready for ${lastFormalizedWa.athleteName}`
                  )}
                </p>
                <p className="text-slate-200">
                  {t("Teléfono registrado en INSCRIBETE:", "Phone from registration:")}{" "}
                  <strong className="font-mono">{lastFormalizedWa.phoneDisplay}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <a
                  href={lastFormalizedWa.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  {t("Enviar por WhatsApp", "Send via WhatsApp")}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lastFormalizedWa.message);
                  }}
                  className="rounded-xl border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  {t("Copiar Mensaje", "Copy Message")}
                </button>
                <button
                  type="button"
                  onClick={() => setLastFormalizedWa(null)}
                  className="rounded-xl border border-white/10 px-2.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Barra de Reportes y Filtro por Toda la Escuela o por Grupo */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0D1322] p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {t("Listado Oficial y Reportes de Atletas", "Official Athletes List & Reports")}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {t("Total en escuela:", "Academy total:")}{" "}
                  <strong className="text-emerald-300">{state.athletes.length}</strong>{" "}
                  · {t("Mostrando en filtro:", "Showing in filter:")}{" "}
                  <strong className="text-amber-300">{filteredAthletes.length}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAthleteCategoryFilter("TODAS")}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    athleteCategoryFilter === "TODAS"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                  }`}
                >
                  {t("Toda la Escuela (General)", "Entire Academy (General)")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (athleteCategoryFilter === "TODAS") {
                      const firstNonEmpty =
                        CHEER_CATEGORIES.find((cat) =>
                          state.athletes.some((a) => a.category === cat)
                        ) ?? CHEER_CATEGORIES[0];
                      setAthleteCategoryFilter(firstNonEmpty);
                    }
                  }}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    athleteCategoryFilter !== "TODAS"
                      ? "border-purple-400 bg-purple-500/20 text-purple-200"
                      : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                  }`}
                >
                  {t("Por Grupo", "By Group")}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                value={athleteNameSearch}
                onChange={(e) => setAthleteNameSearch(e.target.value)}
                placeholder={t(
                  "Buscar en general (nombre, ID, cédula, grupo o teléfono)...",
                  "General search (name, ID, document, group or phone)..."
                )}
                className="flex-1 min-w-[220px] rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00B7A4] focus:outline-none"
              />
              <input
                type="number"
                min={1}
                max={99}
                value={athleteAgeFilter}
                onChange={(e) => setAthleteAgeFilter(e.target.value)}
                placeholder={t("Edad", "Age")}
                aria-label={t("Filtrar por edad", "Filter by age")}
                className="w-full sm:w-20 rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00B7A4] focus:outline-none"
              />
              <select
                aria-label={t("Filtrar por grupo", "Filter by group")}
                value={athleteCategoryFilter}
                onChange={(e) => setAthleteCategoryFilter(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs font-semibold text-white focus:border-[#00B7A4] focus:outline-none"
              >
                <option value="TODAS">
                  {t("Toda la escuela (Todos los grupos)", "All groups")} ({state.athletes.length})
                </option>
                {CHEER_CATEGORIES.map((cat) => {
                  const cnt = state.athletes.filter(
                    (a) => a.category === cat
                  ).length;
                  return (
                    <option key={cat} value={cat}>
                      {cat} ({cnt})
                    </option>
                  );
                })}
              </select>

              {(athleteCategoryFilter !== "TODAS" ||
                athleteNameSearch.trim() !== "" ||
                athleteAgeFilter.trim() !== "") && (
                <button
                  type="button"
                  onClick={() => {
                    setAthleteCategoryFilter("TODAS");
                    setAthleteNameSearch("");
                    setAthleteAgeFilter("");
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer shrink-0"
                >
                  {t("Limpiar filtros", "Clear filters")}
                </button>
              )}

              <button
                type="button"
                disabled={filteredAthletes.length === 0}
                onClick={() =>
                  generateAthletesListPdf(filteredAthletes, categoryLabel)
                }
                className="rounded-xl bg-[#00B7A4] px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#14CEBA] disabled:opacity-40 cursor-pointer shrink-0"
              >
                {t(
                  "Descargar Listado PDF (Membretado)",
                  "Download Athletes List PDF"
                )}
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-3">
              <h2 className="text-lg font-bold text-white">
                {t("Atletas", "Athletes")} ({filteredAthletes.length})
              </h2>
              {filteredAthletes.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {state.athletes.length === 0
                    ? t(
                        "Aún no hay atletas formalizados. Formaliza un aspirante desde el módulo INSCRIPCION o Evaluación.",
                        "No formalized athletes yet."
                      )
                    : t(
                        "No hay atletas en este grupo.",
                        "No athletes in this category."
                      )}
                </p>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {filteredAthletes.map((ath) => (
                    <button
                      key={ath.athleteId}
                      type="button"
                      onClick={() => setSelectedAthleteId(ath.athleteId)}
                      className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                        selectedAthlete?.athleteId === ath.athleteId
                          ? "border-emerald-400 bg-emerald-500/10"
                          : "border-white/10 bg-[#070B14]/60 hover:border-white/25"
                      }`}
                    >
                      <p className="text-sm font-bold text-white">
                        {ath.fullName}
                      </p>
                      <p className="font-mono text-[11px] text-amber-300">
                        ID: {ath.athleteId}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {ath.category}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Usuario: <strong>{ath.username}</strong> ·{" "}
                        {ath.profileCompleted ? "Ficha Completa" : "Ficha Pendiente"}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 space-y-6">
              {selectedAthlete ? (
                <>
                  <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xl font-extrabold text-white">
                          {selectedAthlete.fullName}
                        </h3>
                        <p className="text-xs text-emerald-300">
                          {selectedAthlete.category} · {selectedAthlete.position}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 font-mono text-xs font-bold text-amber-300">
                          ID: {selectedAthlete.athleteId}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            generateAthleteProfilePdf(selectedAthlete)
                          }
                          className="rounded-xl border border-[#4CE4D4]/40 bg-[#00B7A4]/15 px-3 py-1.5 text-xs font-bold text-[#4CE4D4] hover:bg-[#00B7A4]/25 cursor-pointer"
                        >
                          {t("Perfil del Atleta", "Athlete Profile PDF")}
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3 text-xs pt-2 border-t border-white/10">
                      <div>
                        <span className="text-slate-400 block">Usuario:</span>
                        <span className="font-mono font-bold text-white">
                          {selectedAthlete.username}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">
                          Clave provisional:
                        </span>
                        <span className="font-mono text-amber-300">
                          {selectedAthlete.mustChangePassword
                            ? "123456 (pendiente cambio)"
                            : "Cambiada por atleta"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">
                          Estado de ficha oficial:
                        </span>
                        <span className="text-emerald-300 font-semibold">
                          {selectedAthlete.profileCompleted
                            ? "Completa"
                            : "Pendiente por atleta"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <AthleteCarnet athlete={selectedAthlete} />
                </>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-10 text-center text-sm text-slate-400">
                  Selecciona un atleta para ver su perfil y su carnet digital.
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* MODAL: Agregar Descripción y Ponderación */}
      {showActivityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAddActivityModal}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D1322] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-white">
              Agregar Actividad al Formulario
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Descripción de la actividad *
              </label>
              <input
                type="text"
                required
                value={actDescription}
                onChange={(e) => setActDescription(e.target.value)}
                placeholder="Ej. Ejecución de Toe Touch con brazos firmes"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Ponderación (puntos) *
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={actWeight}
                onChange={(e) => setActWeight(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowActivityModal(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Agregar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5. CONTABILIDAD Y VERIFICACIÓN DE PAGOS (CRÉDITOS Y DÉBITOS) */}
      {activeTab === "contabilidad" && (
        <section className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 rounded-2xl border border-white/10 bg-[#0D1322] p-5">
            <div>
              <h2 className="text-lg font-bold text-white">
                {t("Módulo de Contabilidad: Créditos y Débitos", "Accounting Module: Credits & Debits")}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {t(
                  "Control integral de abonos de atletas, ingresos especiales de la escuela y gastos por facturas, recibos, sueldos y extraordinarios.",
                  "Comprehensive tracking of athlete credits, special school income, and expenses by invoices, receipts, payroll & extraordinary items."
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300">
                  {t("Mes Contable", "Accounting Month")}
                </label>
                <input
                  type="month"
                  value={accountingMonth}
                  onChange={(e) => setAccountingMonth(e.target.value)}
                  className="mt-1 rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                />
              </div>

              <button
                type="button"
                onClick={handleToggleMonthlyAbono}
                className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                  (state.allowMonthlyAbono ?? true)
                    ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                    : "border-rose-400/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                }`}
              >
                {(state.allowMonthlyAbono ?? true)
                  ? t("Abonos Mensuales: Activos", "Monthly Installments: ON")
                  : t("Abonos Mensuales: Desactivados", "Monthly Installments: OFF")}
              </button>

              <button
                type="button"
                onClick={() =>
                  generateAccountingLedgerPdf({
                    monthKey: accountingMonth,
                    approvedPayments: approvedForMonth,
                    specialCredits: specialCreditsMonth,
                    debitExpenses: debitExpensesMonth,
                  })
                }
                className="rounded-xl border border-amber-400/45 bg-amber-400/15 px-3.5 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
              >
                📄 {t("Reporte Libro PDF (Conciliación)", "Ledger PDF Report (Reconciliation)")}
              </button>
              <button
                type="button"
                onClick={openGroupFeesModal}
                className="rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3.5 py-2 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
              >
                💰 {t("Tarifas por Grupo ($)", "Group Fees ($)")}
              </button>

              <button
                type="button"
                onClick={() => setActiveChargesModalOpen(true)}
                className="rounded-xl border border-purple-400/45 bg-[#7E3D97]/30 px-3.5 py-2 text-xs font-extrabold text-purple-100 hover:bg-[#7E3D97]/50 cursor-pointer"
              >
                🏆 {t("Actividades / Torneos Activos", "Active Special Fees")} ({(state.specialCharges ?? []).length})
              </button>
              <button
                type="button"
                onClick={() => setPaymentProofsModalOpen(true)}
                className="rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3.5 py-2 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
              >
                🧾 {t("Comprobantes de Pago de Atletas", "Athlete Payment Proofs")} ({state.payments.length})
              </button>
            </div>
          </div>

          {/* Solicitudes de Correo Zelle de Atletas */}
          {(state.zelleRequests ?? []).length > 0 && (
            <div className="rounded-2xl border border-purple-400/35 bg-[#0D1322] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-purple-200">
                    {t("Solicitudes de Correo Zelle de Atletas", "Athlete Zelle Email Requests")}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {t(
                      "Responde con el correo Zelle para que el atleta pueda verlo al instante en su portal.",
                      "Reply with the Zelle email so the athlete can see it immediately in their portal."
                    )}
                  </p>
                </div>
                <span className="rounded-full bg-purple-500/20 border border-purple-400/30 px-2.5 py-0.5 text-[11px] font-extrabold text-purple-200">
                  {(state.zelleRequests ?? []).filter((z) => z.status === "pendiente").length} {t("pendiente(s)", "pending")}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {(state.zelleRequests ?? []).map((z) => (
                  <div
                    key={z.id}
                    className="rounded-xl border border-white/10 bg-[#070B14] p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-white">{z.athleteName}</p>
                        <p className="text-[10px] font-mono text-amber-300">
                          {z.athleteId} · {z.category}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          z.status === "respondido"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {z.status === "respondido" ? t("Respondido", "Answered") : t("Pendiente", "Pending")}
                      </span>
                    </div>
                    <p className="text-slate-300">{z.message}</p>
                    {z.zelleEmail && (
                      <p className="text-[11px] text-emerald-300 font-mono">
                        Zelle enviado: <strong>{z.zelleEmail}</strong>
                      </p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="email"
                        value={zelleReplyDrafts[z.id] ?? z.zelleEmail ?? ""}
                        onChange={(e) =>
                          setZelleReplyDrafts((prev) => ({ ...prev, [z.id]: e.target.value }))
                        }
                        placeholder="correo.zelle@ejemplo.com"
                        className="flex-1 rounded-lg border border-white/15 bg-[#0D1322] px-3 py-1.5 text-xs text-white focus:border-purple-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplyZelleRequest(z.id)}
                        className="rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-purple-400 cursor-pointer"
                      >
                        {t("Enviar", "Send")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Resumen Global del Mes (Créditos vs Débitos = Balance Neto) */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="text-xs font-semibold text-emerald-300">
                {t("Total Créditos / Abonos del Mes", "Total Monthly Credits")}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-400">
                +${totalCreditsMonth.toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                Mensualidades: ${totalApprovedMonth.toFixed(2)} · Especiales: ${totalSpecialCreditsMonth.toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
              <p className="text-xs font-semibold text-rose-300">
                {t("Total Débitos / Gastos del Mes", "Total Monthly Debits")}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-rose-300">
                -${totalDebitsMonth.toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                {debitExpensesMonth.length} {t("egresos registrados en el mes", "expenses recorded this month")}
              </p>
            </div>
            <div
              className={`rounded-2xl border p-4 ${
                netBalanceMonth >= 0
                  ? "border-cyan-400/35 bg-cyan-500/10"
                  : "border-amber-400/40 bg-amber-500/10"
              }`}
            >
              <p className="text-xs font-semibold text-slate-200">
                {t("Balance Neto del Mes", "Monthly Net Balance")}
              </p>
              <p
                className={`mt-1 text-2xl font-extrabold ${
                  netBalanceMonth >= 0 ? "text-cyan-300" : "text-amber-300"
                }`}
              >
                {netBalanceMonth >= 0 ? "+" : "-"}${Math.abs(netBalanceMonth).toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                {t("Saldo pendiente por cobrar:", "Pending receivables:")} ${totalPendingDebtMonth.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Auditoría Interna Completa y Conciliación por Grupos (Solo Administrador) */}
          {!isCoachOnly && (() => {
            const availableYears = Array.from(
              new Set([
                getCurrentMonthKey().slice(0, 4),
                accountingMonth.slice(0, 4),
                "2025",
                "2026",
                "2027",
                ...state.payments.map((p) => p.monthKey.slice(0, 4)),
              ])
            )
              .filter((y) => /^\d{4}$/.test(y))
              .sort();
            const auditScope = {
              mode: auditReportMode,
              monthKey: accountingMonth,
              year: auditReportYear,
              groupFilter: auditGroupFilter,
            };
            const reconciliation = computeGroupReconciliation(state, auditScope);
            const allGroupOptions = Array.from(
              new Set([
                ...CHEER_CATEGORIES,
                ...state.athletes.map((a) => a.category).filter(Boolean),
              ])
            );

            return (
              <div className="rounded-2xl border border-emerald-400/30 bg-[#0D1322] p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-emerald-300">
                      {t(
                        "Auditoría Interna y Conciliación por Grupos (PDF / Excel)",
                        "Internal Audit & Group Reconciliation (PDF / Excel)"
                      )}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {t(
                        "Descarga la contabilidad completa del sistema o el detalle de pagos realizados y faltantes por grupo, por mes o por año completo.",
                        "Download full system accounting or group-by-group paid vs missing athlete payments by month or full year."
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5">
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 mb-1">
                        {t("Período del Reporte", "Report Period")}
                      </span>
                      <div className="inline-flex rounded-xl border border-white/15 bg-[#070B14] p-0.5">
                        <button
                          type="button"
                          onClick={() => setAuditReportMode("month")}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                            auditReportMode === "month"
                              ? "bg-emerald-500 text-slate-950"
                              : "text-slate-300 hover:text-white"
                          }`}
                        >
                          {t("Por Mes", "Monthly")} ({accountingMonth})
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuditReportMode("year")}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                            auditReportMode === "year"
                              ? "bg-cyan-400 text-slate-950"
                              : "text-slate-300 hover:text-white"
                          }`}
                        >
                          {t("Año Completo", "Full Year")}
                        </button>
                      </div>
                    </div>

                    {auditReportMode === "year" && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          {t("Año", "Year")}
                        </label>
                        <select
                          value={auditReportYear}
                          onChange={(e) => setAuditReportYear(e.target.value)}
                          className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          {availableYears.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">
                        {t("Filtrar Grupo", "Filter Group")}
                      </label>
                      <select
                        value={auditGroupFilter}
                        onChange={(e) => setAuditGroupFilter(e.target.value)}
                        className="max-w-[230px] rounded-xl border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs text-white"
                      >
                        <option value="TODAS">
                          {t("Todos los grupos", "All groups")}
                        </option>
                        {allGroupOptions.map((grp) => (
                          <option key={grp} value={grp}>
                            {grp}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Botones de Descarga PDF y Excel */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => generateFullAccountingPdf(state, auditScope)}
                    className="rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-2.5 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 cursor-pointer text-left"
                  >
                    📄 {t("Contabilidad Completa (PDF)", "Full Accounting (PDF)")}
                    <span className="block text-[10px] font-normal text-amber-100/75 mt-0.5">
                      {reconciliation.periodLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => generateFullAccountingExcel(state, auditScope)}
                    className="rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-2.5 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer text-left"
                  >
                    📊 {t("Contabilidad Completa (Excel)", "Full Accounting (Excel)")}
                    <span className="block text-[10px] font-normal text-emerald-100/75 mt-0.5">
                      {reconciliation.periodLabel} (.xlsx)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => generateGroupPaymentsPdf(state, auditScope)}
                    className="rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2.5 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer text-left"
                  >
                    📄 {t("Pagos por Grupos (PDF)", "Group Payments (PDF)")}
                    <span className="block text-[10px] font-normal text-cyan-100/75 mt-0.5">
                      {t("Realizados y faltantes", "Paid & missing")}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => generateGroupPaymentsExcel(state, auditScope)}
                    className="rounded-xl border border-purple-400/45 bg-purple-500/20 px-3 py-2.5 text-xs font-extrabold text-purple-200 hover:bg-purple-500/30 cursor-pointer text-left"
                  >
                    📊 {t("Pagos por Grupos (Excel)", "Group Payments (Excel)")}
                    <span className="block text-[10px] font-normal text-purple-100/75 mt-0.5">
                      {t("Realizados y faltantes (.xlsx)", "Paid & missing (.xlsx)")}
                    </span>
                  </button>
                </div>

                {/* Tabla visual de Conciliación por Grupos (Realizados vs Faltantes) */}
                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#070B14]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-white/5 text-[11px] uppercase text-slate-300">
                      <tr>
                        <th className="px-3 py-2.5">{t("Grupo", "Group")}</th>
                        <th className="px-3 py-2.5 text-center">{t("Atletas", "Athletes")}</th>
                        <th className="px-3 py-2.5 text-right">{t("Esperado", "Expected")}</th>
                        <th className="px-3 py-2.5 text-right text-emerald-300">{t("Realizado", "Paid")}</th>
                        <th className="px-3 py-2.5 text-right text-amber-300">{t("Por Verificar", "Pending")}</th>
                        <th className="px-3 py-2.5 text-right text-rose-300">{t("Faltante", "Missing")}</th>
                        <th className="px-3 py-2.5 text-right">{t("% Cobro", "Rate")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {reconciliation.groups.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-3 py-4 text-center text-slate-400">
                            {t("No hay atletas registrados en los grupos seleccionados.", "No athletes found in selected groups.")}
                          </td>
                        </tr>
                      ) : (
                        reconciliation.groups.map((grp) => (
                          <tr key={grp.category} className="hover:bg-white/[0.03]">
                            <td className="px-3 py-2 font-semibold text-white">
                              {grp.category}
                              <span className="ml-2 text-[10px] text-slate-400">
                                (${grp.monthlyFee}/mes)
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center text-slate-300">
                              {grp.athletesCount}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-200">
                              ${grp.expectedAmount.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-emerald-400">
                              ${grp.paidAmount.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-amber-300">
                              ${grp.pendingApprovalAmount.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-rose-400">
                              ${grp.missingAmount.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-cyan-300">
                              {grp.collectionRate.toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {reconciliation.groups.length > 0 && (
                      <tfoot className="border-t border-white/15 bg-white/5 font-extrabold text-white">
                        <tr>
                          <td className="px-3 py-2.5">
                            {t("TOTAL GENERAL", "GRAND TOTAL")} ({reconciliation.periodLabel})
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {reconciliation.totalAthletes}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            ${reconciliation.totalExpected.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-emerald-400">
                            ${reconciliation.totalPaid.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                            ${reconciliation.totalPendingApproval.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-rose-400">
                            ${reconciliation.totalMissing.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-cyan-300">
                            {reconciliation.collectionRate.toFixed(1)}%
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Selector de Sub-módulo: Créditos/Abonos vs Débitos/Gastos */}
          <div className="flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-[#0D1322] p-2">
            <button
              type="button"
              onClick={() => setAccountingView("creditos")}
              className={`flex-1 min-w-[200px] rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
                accountingView === "creditos"
                  ? "bg-emerald-500 text-slate-950 shadow-lg"
                  : "text-slate-300 hover:bg-white/5"
              }`}
            >
              1. {t("Créditos y Abonos (Ingresos)", "Credits & Payments (Income)")}
            </button>
            <button
              type="button"
              onClick={() => setAccountingView("debitos")}
              className={`flex-1 min-w-[200px] rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
                accountingView === "debitos"
                  ? "bg-rose-500 text-white shadow-lg"
                  : "text-slate-300 hover:bg-white/5"
              }`}
            >
              2. {t("Débitos y Gastos de la Escuela", "Debits & School Expenses")}
            </button>
          </div>

          {accountingView === "creditos" ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-4">
                  <p className="text-xs text-slate-400">{t("Esperado Mensualidades", "Expected Monthly Fees")}</p>
                  <p className="mt-1 text-2xl font-extrabold text-white">${totalExpectedMonth.toFixed(2)}</p>
                </div>
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <p className="text-xs text-emerald-300">{t("Abonos Mensualidad Aprobados", "Approved Monthly Fees")}</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-400">${totalApprovedMonth.toFixed(2)}</p>
                </div>
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                  <p className="text-xs text-cyan-300">{t("Pagos Especiales / Extras", "Special Payments / Extras")}</p>
                  <p className="mt-1 text-2xl font-extrabold text-cyan-300">${totalSpecialCreditsMonth.toFixed(2)}</p>
                </div>
                <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
                  <p className="text-xs text-amber-300">{t("Comprobantes por Verificar", "Proofs to Verify")}</p>
                  <p className="mt-1 text-2xl font-extrabold text-amber-300">{pendingPaymentsCount}</p>
                </div>
              </div>

              {/* Cargar Pago Especial / Ingreso del Equipo o Escuela */}
              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={handleAddSpecialCredit}
                  className="rounded-2xl border border-emerald-500/25 bg-[#0D1322] p-5 space-y-3.5"
                >
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {t("Registrar Pago Especial (Escuela / Equipo)", "Register Special Income (School / Team)")}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {t(
                        "Carga patrocinios, aportes, ventas de uniformes, entradas de eventos u otros créditos directos.",
                        "Record sponsorships, donations, merchandise sales, event tickets or other direct credits."
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Fecha", "Date")}
                      </label>
                      <input
                        type="date"
                        value={creditDate}
                        onChange={(e) => setCreditDate(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white [color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Origen / Tipo *", "Source / Type *")}
                      </label>
                      <select
                        value={creditSource}
                        onChange={(e) => setCreditSource(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      >
                        <option value="Patrocinio / Aporte">Patrocinio / Aporte</option>
                        <option value="Evento / Competencia">Evento / Competencia</option>
                        <option value="Uniformes / Materiales">Uniformes / Materiales</option>
                        <option value="Inscripción / Matrícula">Inscripción / Matrícula</option>
                        <option value="Otro Ingreso Especial">Otro Ingreso Especial</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Concepto del Crédito *", "Credit Concept *")}
                      </label>
                      <input
                        type="text"
                        required
                        value={creditConcept}
                        onChange={(e) => setCreditConcept(e.target.value)}
                        placeholder={t("Ej. Aporte patrocinante copa nacional", "e.g. National cup sponsorship")}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Monto ($) *", "Amount ($) *")}
                      </label>
                      <input
                        type="number"
                        required
                        min={0.01}
                        step="0.01"
                        value={creditAmount}
                        onChange={(e) => setCreditAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {t("Observaciones (opcional)", "Notes (optional)")}
                    </label>
                    <input
                      type="text"
                      value={creditNotes}
                      onChange={(e) => setCreditNotes(e.target.value)}
                      placeholder={t("Referencia, banco o detalle adicional", "Reference, bank or extra detail")}
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    + {t("Cargar Crédito Especial", "Record Special Credit")}
                  </button>
                </form>

                {/* Listado de Créditos Especiales del Mes */}
                <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-white">
                      {t("Ingresos Especiales del Mes", "Monthly Special Credits")} ({specialCreditsMonth.length})
                    </h3>
                    <span className="font-mono text-sm font-extrabold text-emerald-300">
                      +${totalSpecialCreditsMonth.toFixed(2)}
                    </span>
                  </div>
                  {specialCreditsMonth.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      {t("No hay pagos especiales cargados en este mes.", "No special credits recorded for this month.")}
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {specialCreditsMonth.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14]/80 p-3 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                {c.source}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">{c.date}</span>
                            </div>
                            <p className="font-bold text-white">{c.concept}</p>
                            {c.notes && <p className="text-[11px] text-slate-400">{c.notes}</p>}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-sm font-extrabold text-emerald-400">
                              +${c.amount.toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteSpecialCredit(c.id)}
                              className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>
          ) : (
            /* SUB-MÓDULO 2: DÉBITOS Y GASTOS DE LA ESCUELA */
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    "Factura",
                    "Recibo",
                    "Sueldos y Salarios",
                    "Gasto Especial / Extraordinario",
                  ] as DebitCategory[]
                ).map((cat) => {
                  const sumCat = debitExpensesMonth
                    .filter((d) => d.category === cat)
                    .reduce((s, d) => s + d.amount, 0);
                  return (
                    <div
                      key={cat}
                      className="rounded-2xl border border-rose-500/25 bg-[#0D1322] p-4"
                    >
                      <p className="text-xs text-slate-300 font-semibold">{cat}</p>
                      <p className="mt-1 text-2xl font-extrabold text-rose-300">
                        -${sumCat.toFixed(2)}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* Formulario de Registro de Gasto / Débito */}
                <form
                  onSubmit={handleAddDebitExpense}
                  className="rounded-2xl border border-rose-500/25 bg-[#0D1322] p-5 space-y-3.5"
                >
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {t("Registrar Débito / Gasto de la Escuela", "Register School Debit / Expense")}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {t(
                        "Desglosa los egresos por factura, recibo, sueldos y salarios o gasto especial/extraordinario.",
                        "Break down expenses by invoice, receipt, payroll & salaries or extraordinary expense."
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Tipo de Gasto *", "Expense Type *")}
                      </label>
                      <select
                        value={debitCategory}
                        onChange={(e) => setDebitCategory(e.target.value as DebitCategory)}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      >
                        <option value="Factura">Factura</option>
                        <option value="Recibo">Recibo</option>
                        <option value="Sueldos y Salarios">Sueldos y Salarios</option>
                        <option value="Gasto Especial / Extraordinario">
                          Gasto Especial / Extraordinario
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Fecha", "Date")}
                      </label>
                      <input
                        type="date"
                        value={debitDate}
                        onChange={(e) => setDebitDate(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white [color-scheme:dark]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Nro. Factura / Recibo (opcional)", "Invoice / Receipt # (optional)")}
                      </label>
                      <input
                        type="text"
                        value={debitDocNum}
                        onChange={(e) => setDebitDocNum(e.target.value)}
                        placeholder="Ej. FAC-00412"
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Beneficiario / Proveedor *", "Payee / Provider *")}
                      </label>
                      <input
                        type="text"
                        required
                        value={debitBeneficiary}
                        onChange={(e) => setDebitBeneficiary(e.target.value)}
                        placeholder={t("Ej. Entrenador / Alquiler Gimnasio", "e.g. Coach / Gym Rent")}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Concepto / Descripción *", "Concept / Description *")}
                      </label>
                      <input
                        type="text"
                        required
                        value={debitConcept}
                        onChange={(e) => setDebitConcept(e.target.value)}
                        placeholder={t("Ej. Pago de quincena / Compra colchonetas", "e.g. Payroll / Mat purchase")}
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {t("Monto ($) *", "Amount ($) *")}
                      </label>
                      <input
                        type="number"
                        required
                        min={0.01}
                        step="0.01"
                        value={debitAmount}
                        onChange={(e) => setDebitAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {t("Observaciones (opcional)", "Notes (optional)")}
                    </label>
                    <input
                      type="text"
                      value={debitNotes}
                      onChange={(e) => setDebitNotes(e.target.value)}
                      placeholder={t("Detalle adicional del pago", "Additional payment detail")}
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-rose-500 py-2.5 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
                  >
                    + {t("Registrar Débito / Gasto", "Record Debit / Expense")}
                  </button>
                </form>

                {/* Desglose de Débitos Registrados */}
                <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-white">
                      {t("Desglose de Gastos del Mes", "Monthly Expense Breakdown")}
                    </h3>
                    <select
                      value={debitFilterCategory}
                      onChange={(e) =>
                        setDebitFilterCategory(e.target.value as DebitCategory | "TODOS")
                      }
                      className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs text-white"
                    >
                      <option value="TODOS">{t("Todos los tipos", "All types")}</option>
                      <option value="Factura">Factura</option>
                      <option value="Recibo">Recibo</option>
                      <option value="Sueldos y Salarios">Sueldos y Salarios</option>
                      <option value="Gasto Especial / Extraordinario">
                        Gasto Especial / Extraordinario
                      </option>
                    </select>
                  </div>

                  {(() => {
                    const visibleDebits =
                      debitFilterCategory === "TODOS"
                        ? debitExpensesMonth
                        : debitExpensesMonth.filter(
                            (d) => d.category === debitFilterCategory
                          );
                    if (visibleDebits.length === 0) {
                      return (
                        <p className="py-10 text-center text-xs text-slate-400">
                          {t(
                            "No hay gastos registrados con este filtro en el mes.",
                            "No expenses recorded for this filter in the selected month."
                          )}
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {visibleDebits.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14]/80 p-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                                  {d.category}
                                </span>
                                {d.documentNumber && (
                                  <span className="font-mono text-[10px] text-amber-300">
                                    #{d.documentNumber}
                                  </span>
                                )}
                                <span className="font-mono text-[10px] text-slate-400">
                                  {d.date}
                                </span>
                              </div>
                              <p className="font-bold text-white">{d.concept}</p>
                              <p className="text-[11px] text-slate-300">
                                {t("Beneficiario:", "Payee:")} {d.beneficiary}
                              </p>
                              {d.notes && (
                                <p className="text-[11px] text-slate-400">{d.notes}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-sm font-extrabold text-rose-300">
                                -${d.amount.toFixed(2)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteDebitExpense(d.id)}
                                className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 6. LISTA DE MOROSOS Y NOTIFICACIONES DE PAGO */}
      {activeTab === "morosos" && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-rose-500/30 bg-[#0D1322] p-5">
            <div>
              <h2 className="text-lg font-bold text-white">
                {t("Lista de Atletas Morosos", "Overdue Athletes List")} ({accountingMonth})
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {t(
                  "Los pagos de la academia se reciben hasta el día 15 de cada mes. Envía notificaciones de pago a quienes aún no completan su mensualidad.",
                  "Academy payments are due by the 15th of each month. Send payment notifications to athletes with pending fees."
                )}
              </p>
            </div>

            {defaultersList.length > 0 && (
              <div className="flex flex-wrap gap-2 shrink-0">
                {([5, 10, 15] as const).map((dayNum) => (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => {
                      const { nextState, sentCount } = syncScheduledPaymentReminders(
                        state,
                        dayNum
                      );
                      onStateChange(nextState);
                      setNotifyFeedback(
                        sentCount > 0
                          ? t(
                              `Se enviaron ${sentCount} recordatorio(s) programados del día ${dayNum}.`,
                              `Sent ${sentCount} scheduled reminder(s) for day ${dayNum}.`
                            )
                          : t(
                              `Los recordatorios del día ${dayNum} ya fueron enviados este mes.`,
                              `Reminders for day ${dayNum} were already sent this month.`
                            )
                      );
                    }}
                    className="rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                  >
                    {t(`Recordatorio Día ${dayNum}`, `Day ${dayNum} Reminder`)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleNotifyAllDefaulters}
                  className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
                >
                  {t(
                    `Notificar a Todos (${defaultersList.length})`,
                    `Notify All (${defaultersList.length})`
                  )}
                </button>
              </div>
            )}
          </div>

          {notifyFeedback && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {notifyFeedback}
            </div>
          )}

          {defaultersList.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-8 text-center text-xs text-slate-400">
              {state.athletes.length === 0
                ? t("No hay atletas formalizados aún.", "No formalized athletes yet.")
                : t(
                    "¡Excelente! Todos los atletas están al día con el mes seleccionado.",
                    "Great! All athletes are up to date for the selected month."
                  )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {defaultersList.map((ath) => {
                const athPayStatus = getAthletePaymentStatus(state, ath);
                return (
                <div
                  key={ath.athleteId}
                  className={`rounded-2xl border bg-[#0D1322] p-5 space-y-3 ${
                    athPayStatus.isSuspended
                      ? "border-rose-500/60"
                      : "border-rose-500/25"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">{ath.fullName}</p>
                      <p className="text-[11px] font-mono text-amber-300">{ath.athleteId}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{ath.category}</p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        athPayStatus.isSuspended
                          ? "bg-rose-600 text-white"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {athPayStatus.isSuspended
                        ? t("SUSPENDIDO (3 meses)", "SUSPENDED (3 mos)")
                        : t("Moroso", "Overdue")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    {ath.repPhone
                      ? t("Tel. Representante:", "Guardian Phone:")
                      : t("Teléfono:", "Phone:")}{" "}
                    {ath.repPhone || ath.phone || t("No registrado", "Not registered")}
                  </p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => handleSendPaymentNotification(ath.athleteId, ath.fullName)}
                      className="w-full rounded-xl border border-amber-400/40 bg-amber-400/15 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                    >
                      {t("Enviar Notificación de Pago", "Send Payment Notification")}
                    </button>
                    {(() => {
                      const rawPhone = (ath.repPhone || ath.phone || "").trim();
                      let digits = rawPhone.replace(/\D/g, "");
                      if (digits.startsWith("0")) digits = "58" + digits.slice(1);
                      if (digits.length < 7) return null;
                      const statusLabel = athPayStatus.isSuspended
                        ? "SUSPENDIDO POR MOROSIDAD (3 meses o más)"
                        : "PAGO PENDIENTE / MOROSO";
                      const waMsg = [
                        `Hola ${ath.repName ? ath.repName : ath.fullName}, te saludamos de *SYNERGIA All Stars Cheer*.`,
                        ``,
                        `Te enviamos este *Aviso Administrativo de Cobro* correspondiente al atleta:`,
                        `• *Atleta:* ${ath.fullName}`,
                        `• *ID:* ${ath.athleteId}`,
                        `• *Grupo:* ${ath.category}`,
                        `• *Estatus:* ${statusLabel}`,
                        ``,
                        `Por favor, regulariza tu mensualidad a través del módulo *Pagos* en el Sistema SYNERGIA o envíanos tu comprobante de pago por este medio para actualizar tu solvencia.`,
                        ``,
                        `¡Gracias por tu atención!`,
                      ].join("\n");
                      return (
                        <a
                          href={`https://wa.me/${digits}?text=${encodeURIComponent(waMsg)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 transition-colors"
                        >
                          <span>📲</span>
                          <span>{t("Enviar Aviso por WhatsApp", "Send WhatsApp Notice")}</span>
                        </a>
                      );
                    })()}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 7. SOLICITUDES DE MATERIALES DE ATLETAS */}
      {activeTab === "solicitudes" && (
        <section className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5">
            <h2 className="text-lg font-bold text-white">
              {t("Solicitudes de Uniformes y Materiales", "Uniform & Material Requests")} ({state.materialRequests.length})
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {t(
                "Solicitudes exclusivas enviadas por los atletas para sus entrenamientos.",
                "Exclusive requests submitted by athletes for their training."
              )}
            </p>
          </div>

          {state.materialRequests.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-8 text-center text-xs text-slate-400">
              {t("No hay solicitudes de materiales registradas.", "No material requests registered.")}
            </div>
          ) : (
            <div className="space-y-4">
              {state.materialRequests.map((req) => {
                const draft = reqFeedbackDrafts[req.id] ?? {
                  cost: req.estimatedCost !== undefined ? String(req.estimatedCost) : "",
                  deliveryDate: req.deliveryDate ?? "",
                  response: req.coachResponse ?? "",
                };
                return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 text-xs space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{req.athleteName}</span>
                        <span className="font-mono text-amber-300">{req.athleteId}</span>
                        <span className="rounded-md bg-[#7E3D97]/30 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                          {req.itemType} (x{req.quantity})
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            req.status === "entregado"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : req.status === "aprobado"
                              ? "bg-sky-500/20 text-sky-300"
                              : "bg-amber-400/20 text-amber-300"
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-slate-200">{req.detail}</p>
                      {req.notes && <p className="text-slate-400">{req.notes}</p>}
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      {req.status === "pendiente" && (
                        <button
                          type="button"
                          onClick={() => handleUpdateRequestStatus(req.id, "aprobado")}
                          className="rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                        >
                          {t("Aprobar", "Approve")}
                        </button>
                      )}
                      {req.status !== "entregado" && (
                        <button
                          type="button"
                          onClick={() => handleUpdateRequestStatus(req.id, "entregado")}
                          className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          {t("Marcar Entregado", "Mark Delivered")}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Feedback de costo y fecha de entrega para el atleta */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-white/10 bg-[#070B14]/80 p-3.5 items-end">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                        {t("Costo del Material ($)", "Material Cost ($)")}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={draft.cost}
                        onChange={(e) =>
                          setReqFeedbackDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, cost: e.target.value },
                          }))
                        }
                        placeholder="0.00"
                        className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                        {t("Fecha de Entrega", "Delivery Date")}
                      </label>
                      <input
                        type="date"
                        value={draft.deliveryDate}
                        onChange={(e) =>
                          setReqFeedbackDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, deliveryDate: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white [color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                        {t("Respuesta al Atleta", "Feedback to Athlete")}
                      </label>
                      <input
                        type="text"
                        value={draft.response}
                        onChange={(e) =>
                          setReqFeedbackDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, response: e.target.value },
                          }))
                        }
                        placeholder="Ej. Disponible en sede tras pago"
                        className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSaveRequestFeedback(req.id)}
                      className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                    >
                      {t("Enviar Respuesta", "Send Feedback")}
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 8. EVENTOS DEL CALENDARIO PÚBLICO (SOLO ENTRENADORES) */}
      {activeTab === "eventos" && (
        <section className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleAddEvent}
            className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4"
          >
            <div>
              <h2 className="text-lg font-bold text-white">
                {t("Agregar Nuevo Evento", "Add New Event")}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {t(
                  "Los eventos creados aquí se muestran automáticamente en el calendario público de la página.",
                  "Events created here appear automatically on the public website calendar."
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Título del Evento *", "Event Title *")}
              </label>
              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder={t("Ej. Campeonato Regional All Star", "E.g. Regional All Star Championship")}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Día del Evento *", "Event Date *")}
                </label>
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white [color-scheme:dark] focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Hora *", "Time *")}
                </label>
                <input
                  type="text"
                  required
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  placeholder="Ej. 09:00 am – 04:00 pm"
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Sede / Lugar", "Location")}
                </label>
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Grupo", "Group")}
                </label>
                <input
                  type="text"
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value)}
                  placeholder="Competencia / Evaluación / Gala"
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Descripción del Evento", "Event Description")}
              </label>
              <textarea
                rows={3}
                value={evDescription}
                onChange={(e) => setEvDescription(e.target.value)}
                placeholder={t("Detalles, indicaciones o requisitos del evento...", "Event details, notes or requirements...")}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="rounded-2xl border border-[#00B7A4]/35 bg-[#00B7A4]/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#4CE4D4]">
                  {t("Aviso y Recordatorio a Atletas", "Athlete Notice & Reminder")}
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evSendNotice}
                    onChange={(e) => setEvSendNotice(e.target.checked)}
                    className="h-4 w-4 accent-[#00B7A4]"
                  />
                  {t("Enviar aviso automático", "Send automatic notice")}
                </label>
              </div>

              {evSendNotice && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-200">
                      {t("Días de anticipación para recordatorio", "Reminder days in advance")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={evReminderDays}
                      onChange={(e) => setEvReminderDays(e.target.value)}
                      className="mt-1 w-28 rounded-xl border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-200">
                        {t("Grupos a notificar:", "Groups to notify:")}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEvTargetAll(true);
                          setEvSelectedCategories([]);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          evTargetAll
                            ? "bg-[#00B7A4] text-slate-950"
                            : "border border-white/20 text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        {t("Todos los grupos", "All groups")}
                      </button>
                    </div>

                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {CHEER_CATEGORIES.map((cat) => {
                        const selected =
                          !evTargetAll && evSelectedCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleEvCategory(cat)}
                            className={`rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-semibold transition-all cursor-pointer ${
                              selected
                                ? "border-[#9D5BB8] bg-[#7E3D97]/35 text-white"
                                : "border-white/10 bg-[#070B14]/70 text-slate-300 hover:border-white/30"
                            }`}
                          >
                            {selected ? "✓ " : ""}
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-2xl border border-[#9D5BB8]/35 bg-[#7E3D97]/10 p-4 space-y-2">
              <label className="block text-xs font-bold text-purple-200">
                {t("Flyer del Evento (Opcional · Se visualiza en ventana flotante)", "Event Flyer (Optional · Viewed in floating modal)")}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleEvFlyerUpload}
                className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#7E3D97]/40 file:px-3 file:py-2 file:text-xs file:font-bold file:text-purple-100"
              />
              {evFlyerDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={evFlyerDataUrl}
                  alt="Vista previa flyer"
                  className="mt-2 h-32 w-auto rounded-xl border border-white/15 object-contain"
                />
              )}
            </div>

            {evSavedMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {evSavedMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#00B7A4] py-3 text-sm font-bold text-slate-950 hover:bg-[#14CEBA] cursor-pointer"
            >
              {t("Guardar y Publicar Evento", "Save & Publish Event")}
            </button>
          </form>

          {/* Lista de eventos ya configurados (para visualizar flyer o eliminar) */}
          <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">
              {t("Eventos Configurados", "Configured Events")} ({state.events.length})
            </h2>

            {state.events.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                {t("No hay eventos configurados.", "No events configured.")}
              </p>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {state.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-white/10 bg-[#070B14]/85 p-4 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-amber-300">
                          {ev.date}
                        </span>
                        <span className="ml-2 rounded-full bg-[#7E3D97]/30 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                          {ev.category}
                        </span>
                        <h3 className="mt-1 text-sm font-bold text-white">
                          {ev.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev.id)}
                        className="shrink-0 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        {t("Eliminar", "Delete")}
                      </button>
                    </div>

                    <p className="text-slate-300">
                      {ev.time} · {ev.location}
                    </p>
                    {ev.description && (
                      <p className="text-slate-400">{ev.description}</p>
                    )}

                    {ev.flyerDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setCoachFlyerModal({
                            title: ev.title,
                            url: ev.flyerDataUrl!,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#9D5BB8]/50 bg-[#7E3D97]/25 px-3 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-[#7E3D97]/45 cursor-pointer"
                      >
                        {t("Ver Flyer en Ventana", "View Flyer")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Galería Pública: Cierre de Año 2026 */}
          <div className="lg:col-span-2 rounded-3xl border border-amber-400/35 bg-[#0D1322] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  🎉 {t("Galería Cierre de Año 2026 (Página Principal)", "Year-End Closing 2026 Gallery (Homepage)")}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    "Sube las fotos del evento de Cierre de Año 2026 para que todos los padres y atletas puedan verlas en la ventana flotante de la página principal.",
                    "Upload Year-End 2026 event photos so all parents and athletes can view them in the homepage floating gallery."
                  )}
                </p>
              </div>
              <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200">
                {(state.yearEndPhotos ?? []).length} {t("foto(s) publicada(s)", "published photo(s)")}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  {t("Descripción / Título (opcional, aplica a la subida)", "Caption / Title (optional)")}
                </label>
                <input
                  type="text"
                  value={yearEndCaption}
                  onChange={(e) => setYearEndCaption(e.target.value)}
                  placeholder={t("Ej. Premiación Mini Titans · Cierre 2026", "e.g. Awards ceremony · Year-End 2026")}
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-amber-300 mb-1">
                  {t("Subir una o varias fotos del evento *", "Upload one or more event photos *")}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={yearEndUploading}
                  onChange={handleUploadYearEndPhotos}
                  className="w-full rounded-xl border border-amber-400/35 bg-[#070B14] px-3 py-2 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-amber-400 file:px-3 file:py-1.5 file:text-xs file:font-extrabold file:text-slate-950 cursor-pointer"
                />
              </div>
            </div>

            {yearEndUploading && (
              <p className="text-xs font-semibold text-amber-300">
                {t("Procesando y subiendo fotos...", "Processing and uploading photos...")}
              </p>
            )}

            {(state.yearEndPhotos ?? []).length > 0 && (
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 pt-2">
                {(state.yearEndPhotos ?? []).map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative overflow-hidden rounded-xl border border-white/10 bg-[#070B14]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.imageDataUrl}
                      alt={photo.caption || "Cierre 2026"}
                      className="h-28 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteYearEndPhoto(photo.id)}
                      className="absolute top-1.5 right-1.5 rounded-lg bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                    >
                      ✕
                    </button>
                    {photo.caption && (
                      <p className="truncate px-2 py-1 text-[10px] text-slate-300">
                        {photo.caption}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 9. CONTROL DE ASISTENCIA QR Y CARNET */}
      {activeTab === "asistencia" && (
        <AttendanceControl
          state={state}
          onStateChange={onStateChange}
          recordedBy={currentUser?.username ?? "coach"}
          allowedGroups={coachAllowedGroups}
        />
      )}

      {/* 10. ESTADÍSTICAS Y MÉTRICAS DE PÁGINA */}
      {activeTab === "metricas" && (() => {
        const avgSeconds =
          analytics.totalVisits > 0
            ? analytics.totalDurationSeconds / analytics.totalVisits
            : 0;
        const rankedSections = Object.entries(analytics.sectionViews).sort(
          (a, b) => b[1] - a[1]
        );
        const topSection = rankedSections[0] ?? ["Inicio", 0];
        const maxSectionViews = Math.max(1, topSection[1]);

        const rankedCountries = Object.entries(analytics.visitsByCountry).sort(
          (a, b) => b[1] - a[1]
        );
        const totalCountryVisits = Math.max(
          1,
          rankedCountries.reduce((s, [, v]) => s + v, 0)
        );

        return (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0D1322] p-5">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {t("Estadísticas y Métricas de la Página", "Website Statistics & Metrics")}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {t(
                    "Datos vinculados en tiempo real con la navegación, duración de sesiones y origen de los visitantes.",
                    "Real-time metrics linked to site navigation, session duration and visitor countries."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => generateAnalyticsPdf(analytics)}
                  className="rounded-xl border border-[#9D5BB8]/60 bg-[#7E3D97] px-4 py-2 text-xs font-bold text-white hover:bg-[#914BAE] cursor-pointer"
                >
                  {t("Reporte PDF (Membretado)", "PDF Report (Letterhead)")}
                </button>
                <button
                  type="button"
                  onClick={() => setAnalytics(loadAnalyticsState())}
                  className="rounded-xl bg-[#00B7A4] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#14CEBA] cursor-pointer"
                >
                  {t("Actualizar Métricas", "Refresh Metrics")}
                </button>
                <button
                  type="button"
                  onClick={() => setAnalytics(resetAnalyticsState())}
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  {t("Reiniciar", "Reset")}
                </button>
              </div>
            </div>

            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#00B7A4]/30 bg-[#0D1322] p-5">
                <p className="text-xs text-slate-400">{t("Visitas Totales", "Total Visits")}</p>
                <p className="mt-1 text-3xl font-black text-[#4CE4D4]">
                  {analytics.totalVisits}
                </p>
              </div>
              <div className="rounded-2xl border border-[#9D5BB8]/35 bg-[#0D1322] p-5">
                <p className="text-xs text-slate-400">{t("Tiempo Total de Duración", "Total Duration")}</p>
                <p className="mt-1 text-3xl font-black text-purple-200">
                  {formatDuration(analytics.totalDurationSeconds)}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0D1322] p-5">
                <p className="text-xs text-slate-400">{t("Tiempo Promedio en Página", "Average Page Duration")}</p>
                <p className="mt-1 text-3xl font-black text-emerald-300">
                  {formatDuration(avgSeconds)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-400/30 bg-[#0D1322] p-5">
                <p className="text-xs text-slate-400">{t("Contenido Más Visto", "Most Viewed Content")}</p>
                <p className="mt-1 text-xl font-extrabold text-amber-300 truncate">
                  {topSection[0]}
                </p>
                <p className="text-[11px] text-slate-400">
                  {topSection[1]} {t("vista(s)", "views")}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Contenido Más Visto */}
              <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-4">
                <h3 className="text-base font-bold text-white">
                  {t("Contenido Más Visto", "Most Viewed Content")}
                </h3>
                <div className="space-y-3">
                  {rankedSections.map(([section, views]) => {
                    const pct = Math.round((views / maxSectionViews) * 100);
                    return (
                      <div key={section} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-200">{section}</span>
                          <span className="font-mono font-bold text-[#4CE4D4]">
                            {views}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#00B7A4] to-[#7E3D97]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Visitas por País */}
              <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-4">
                <h3 className="text-base font-bold text-white">
                  {t("Visitas por País", "Visits by Country")}
                </h3>
                {rankedCountries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    {t("Aún no hay visitas registradas por país.", "No country visits recorded yet.")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {rankedCountries.map(([country, count]) => {
                      const pct = Math.round((count / totalCountryVisits) * 100);
                      return (
                        <div key={country} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-semibold text-slate-200">{country}</span>
                            <span className="font-mono font-bold text-amber-300">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#7E3D97] to-amber-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* 11. GESTIÓN DE USUARIOS ADMINISTRADORES Y ENTRENADORES */}
      {activeTab === "usuarios" && (
        <section className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleCreateSystemUser}
            className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4"
          >
            <div>
              <h2 className="text-lg font-bold text-white">
                {t("Crear Usuario Administrador o Entrenador", "Create Administrator or Coach User")}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t(
                  "Los entrenadores y administradores tienen acceso completo a todos los módulos del sistema (contabilidad, pagos, eventos, reportes y usuarios). Los atletas son usuarios estándar.",
                  "Coaches and administrators have full access to all system modules (accounting, payments, events, reports and users). Athletes are standard users."
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Nombre Completo *", "Full Name *")}
              </label>
              <input
                type="text"
                required
                value={newSysFullName}
                onChange={(e) => setNewSysFullName(e.target.value)}
                placeholder="Ej. Coach Daniela Pérez"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Rol Administrativo *", "Administrative Role *")}
                </label>
                <select
                  value={newSysRole}
                  onChange={(e) =>
                    setNewSysRole(
                      e.target.value as "Administrador" | "Entrenador"
                    )
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                >
                  <option value="Entrenador">
                    {t("Entrenador (Permisos por Grupos)", "Coach (Group Permissions)")}
                  </option>
                  <option value="Administrador">Administrador (Acceso Total)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Usuario *", "Username *")}
                </label>
                <input
                  type="text"
                  required
                  value={newSysUsername}
                  onChange={(e) => setNewSysUsername(e.target.value)}
                  placeholder="Ej. dperez"
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            {newSysRole === "Entrenador" && (() => {
              const availableGroups = Array.from(
                new Set([
                  ...CHEER_CATEGORIES,
                  ...state.athletes.map((a) => a.category).filter(Boolean),
                ])
              );
              return (
                <details className="group rounded-2xl border border-cyan-400/25 bg-[#070B14]/80 p-4">
                  <summary className="flex flex-wrap items-center justify-between gap-2 cursor-pointer list-none select-none">
                    <div>
                      <p className="text-xs font-bold text-cyan-200 flex items-center gap-2">
                        <span>
                          {t(
                            "Permisos de Grupos a Visualizar *",
                            "Group Viewing Permissions *"
                          )}
                        </span>
                        <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                          {newSysAllowedGroups.length}/{availableGroups.length}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {t(
                          "Haz clic para desplegar y marcar los grupos que este entrenador podrá ver y gestionar.",
                          "Click to expand and select the groups this coach can view and manage."
                        )}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-cyan-300 transition-transform group-open:rotate-180">
                      ▼
                    </span>
                  </summary>
                  <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNewSysAllowedGroups(availableGroups)}
                        className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                      >
                        {t("Todos", "All")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewSysAllowedGroups([])}
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        {t("Ninguno", "None")}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {availableGroups.map((grp) => {
                        const checked = newSysAllowedGroups.includes(grp);
                        return (
                          <label
                            key={grp}
                            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                              checked
                                ? "border-cyan-400/50 bg-cyan-500/15 text-white font-semibold"
                                : "border-white/10 bg-[#0D1322] text-slate-300 hover:border-white/25"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNewSysAllowedGroups((prev) =>
                                  prev.includes(grp)
                                    ? prev.filter((g) => g !== grp)
                                    : [...prev, grp]
                                )
                              }
                              className="h-4 w-4 accent-cyan-400 rounded cursor-pointer"
                            />
                            <span className="truncate">{grp}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })()}

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Contraseña *", "Password *")}
              </label>
              <input
                type="password"
                required
                value={newSysPassword}
                onChange={(e) => setNewSysPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            {sysUserError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {sysUserError}
              </div>
            )}
            {sysUserSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {sysUserSuccess}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#00B7A4] py-3 text-sm font-bold text-slate-950 hover:bg-[#14CEBA] cursor-pointer"
            >
              {t("Crear Usuario Administrador", "Create Administrator User")}
            </button>
          </form>

          <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {t("Usuarios del Sistema", "System Users")}
              </h2>
              <span className="rounded-lg bg-purple-500/20 px-2.5 py-1 text-[11px] font-bold text-purple-200">
                {state.athletes.length} {t("Atletas (Estándar)", "Athletes (Standard)")}
              </span>
            </div>

            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {state.systemUsers.map((u) => {
                const isCoachRole =
                  u.role === "Entrenador" && u.accessLevel !== "admin";
                const allGroups = Array.from(
                  new Set([
                    ...CHEER_CATEGORIES,
                    ...state.athletes.map((a) => a.category).filter(Boolean),
                  ])
                );
                return (
                <div
                  key={u.username}
                  className="rounded-2xl border border-white/10 bg-[#070B14]/85 p-4 text-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">
                          {u.fullName}
                        </span>
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {u.role}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-amber-300">
                        Usuario: {u.username}
                      </p>
                    </div>

                    {!["admin", "felix", "daniela"].includes(u.username.toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSystemUser(u.username)}
                        className="shrink-0 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        {t("Eliminar", "Delete")}
                      </button>
                    )}
                  </div>

                  {isCoachRole && (() => {
                    const selectedCount = Array.isArray(u.allowedGroups)
                      ? u.allowedGroups.length
                      : allGroups.length;
                    return (
                      <details className="group border-t border-white/10 pt-2.5">
                        <summary className="flex items-center justify-between gap-2 cursor-pointer list-none select-none rounded-lg border border-white/10 bg-[#0D1322]/70 px-2.5 py-1.5 hover:border-cyan-400/35">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                            <span>{t("Grupos permitidos", "Allowed groups")}</span>
                            <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-extrabold text-cyan-200">
                              {selectedCount}/{allGroups.length}
                            </span>
                          </span>
                          <span className="text-[10px] font-bold text-cyan-300 transition-transform group-open:rotate-180">
                            ▼
                          </span>
                        </summary>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {allGroups.map((grp) => {
                            const hasGrp =
                              !Array.isArray(u.allowedGroups) ||
                              u.allowedGroups.includes(grp);
                            return (
                              <label
                                key={grp}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] cursor-pointer ${
                                  hasGrp
                                    ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200 font-semibold"
                                    : "border-white/10 bg-[#0D1322] text-slate-400"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={hasGrp}
                                  onChange={() =>
                                    handleToggleCoachAllowedGroup(u.username, grp)
                                  }
                                  className="h-3 w-3 accent-cyan-400 rounded cursor-pointer"
                                />
                                <span>{grp}</span>
                              </label>
                            );
                          })}
                        </div>
                      </details>
                    );
                  })()}
                </div>
                );
              })}

              {state.athletes.map((ath) => {
                const athPay = getAthletePaymentStatus(state, ath);
                const isEditing = editAthleteId === ath.athleteId;
                return (
                  <div
                    key={ath.athleteId}
                    className="rounded-2xl border border-purple-500/25 bg-[#070B14]/85 p-4 text-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white truncate">
                            {ath.fullName}
                          </span>
                          <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                            {t("Usuario Estándar (Atleta)", "Standard User (Athlete)")}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              athPay.isSuspended
                                ? "bg-rose-600/30 text-rose-200"
                                : athPay.isOverdue
                                ? "bg-amber-500/25 text-amber-200"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {athPay.isSuspended
                              ? t("Suspendido", "Suspended")
                              : athPay.isOverdue
                              ? t("Moroso", "Overdue")
                              : t("Solvente", "Solvent")}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ath.profileCompleted
                                ? "bg-sky-500/20 text-sky-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {ath.profileCompleted
                              ? t("Perfil Completo", "Profile Complete")
                              : t("Formalización Pendiente", "Pending Profile")}
                          </span>
                        </div>
                        <p className="font-mono text-amber-300">
                          {t("Usuario:", "Username:")} {ath.username} · {t("Clave:", "Pass:")} {ath.password}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {ath.athleteId} · {ath.category} ({ath.position})
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartEditAthleteUser(ath)}
                          className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          {t("Modificar", "Edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteAthleteUser(ath)}
                          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                        >
                          {t("Eliminar", "Delete")}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <form
                        onSubmit={handleSaveEditAthleteUser}
                        className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="space-y-1 text-[11px] text-slate-300">
                            <span>{t("Usuario", "Username")}</span>
                            <input
                              type="text"
                              value={editAthUsername}
                              onChange={(e) => setEditAthUsername(e.target.value)}
                              className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white"
                            />
                          </label>
                          <label className="space-y-1 text-[11px] text-slate-300">
                            <span>{t("Contraseña", "Password")}</span>
                            <input
                              type="text"
                              value={editAthPassword}
                              onChange={(e) => setEditAthPassword(e.target.value)}
                              className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white"
                            />
                          </label>
                          <label className="space-y-1 text-[11px] text-slate-300">
                            <span>{t("Grupo", "Group")}</span>
                            <select
                              value={editAthCategory}
                              onChange={(e) =>
                                setEditAthCategory(
                                  e.target.value as AthleteProfile["category"]
                                )
                              }
                              className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white"
                            >
                              {CHEER_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1 text-[11px] text-slate-300">
                            <span>{t("Posición", "Position")}</span>
                            <select
                              value={editAthPosition}
                              onChange={(e) =>
                                setEditAthPosition(
                                  e.target.value as AthleteProfile["position"]
                                )
                              }
                              className="w-full rounded-lg border border-white/15 bg-[#0D1322] px-2.5 py-1.5 text-xs text-white"
                            >
                              {CHEER_POSITIONS.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditAthleteId(null)}
                            className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                          >
                            {t("Cancelar", "Cancel")}
                          </button>
                          <button
                            type="submit"
                            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                          >
                            {t("Guardar Cambios", "Save Changes")}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Solicitudes de Baja de Atletas */}
          <div className="rounded-3xl border border-rose-500/30 bg-[#0D1322] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  {t("Solicitudes de Baja de Atletas", "Athlete Drop Requests")}
                </h3>
                <p className="text-xs text-slate-400">
                  {t(
                    "Notificaciones enviadas por atletas que desean retirarse de la escuela. Solo el Administrador puede eliminar definitivamente al usuario.",
                    "Notifications sent by athletes requesting withdrawal. Only an Administrator can permanently delete the user."
                  )}
                </p>
              </div>
              <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-200">
                {pendingDropRequests.length} {t("pendiente(s)", "pending")}
              </span>
            </div>

            {pendingDropRequests.length === 0 ? (
              <p className="text-xs text-slate-400">
                {t(
                  "No hay solicitudes de baja pendientes.",
                  "No pending drop requests."
                )}
              </p>
            ) : (
              <div className="space-y-3">
                {pendingDropRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-[#070B14] p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-bold text-white truncate">
                        {req.athleteName}{" "}
                        <span className="font-mono text-xs text-rose-300">
                          ({req.athleteId})
                        </span>
                      </p>
                      <p className="text-xs text-slate-400">
                        {req.category} · {new Date(req.requestedAt).toLocaleString("es-VE")}
                      </p>
                      {req.reason && (
                        <p className="text-xs text-amber-200 italic">
                          {t("Motivo:", "Reason:")} &ldquo;{req.reason}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApproveDropAndDeleteAthlete(req)}
                        className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
                      >
                        {t(
                          "Eliminar Atleta Definitivamente",
                          "Delete Athlete Permanently"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissDropRequest(req.id)}
                        className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
                      >
                        {t("Descartar", "Dismiss")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* MODAL FLOTANTE: Visor de Flyer (Entrenador, sin descarga) */}
      {coachFlyerModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setCoachFlyerModal(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-[24px] border border-white/15 bg-[#0B1120] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <p className="truncate text-sm font-bold text-white">
                {coachFlyerModal.title}
              </p>
              <button
                type="button"
                onClick={() => setCoachFlyerModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex items-center justify-center bg-[#070B14] p-4 max-h-[78vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coachFlyerModal.url}
                alt={coachFlyerModal.title}
                className="max-h-[70vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 12: AUDITORÍA Y LOGS DEL SISTEMA */}
      {activeTab === "auditoria" && (() => {
        const allLogs = state.auditLogs ?? [];
        const filteredLogs = allLogs.filter((log) => {
          const matchesAction =
            auditActionFilter === "TODOS" || log.action === auditActionFilter;
          const q = auditSearch.trim().toLowerCase();
          const matchesQuery =
            !q ||
            log.actorName.toLowerCase().includes(q) ||
            log.actorUsername.toLowerCase().includes(q) ||
            log.module.toLowerCase().includes(q) ||
            log.detail.toLowerCase().includes(q);
          return matchesAction && matchesQuery;
        });

        const badgeClass = (act: AuditActionType) => {
          switch (act) {
            case "INGRESO":
              return "bg-emerald-500/20 text-emerald-300 border-emerald-500/35";
            case "CIERRE_SESION":
              return "bg-slate-500/20 text-slate-300 border-slate-500/35";
            case "CREACION":
              return "bg-sky-500/20 text-sky-300 border-sky-500/35";
            case "MODIFICACION":
              return "bg-amber-500/20 text-amber-300 border-amber-500/35";
            case "ELIMINACION":
              return "bg-rose-500/20 text-rose-300 border-rose-500/35";
            case "EVALUACION":
              return "bg-purple-500/20 text-purple-300 border-purple-500/35";
          }
        };

        return (
          <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {t(
                    "Módulo de Auditoría y Logs del Sistema",
                    "System Audit & Activity Logs"
                  )}
                </h2>
                <p className="text-xs text-slate-400">
                  {t(
                    "Registro cronológico con fecha y hora de ingresos, modificaciones, evaluaciones y eliminaciones.",
                    "Chronological record with date and time of logins, modifications, evaluations and deletions."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start">
                <span className="rounded-xl bg-cyan-500/15 border border-cyan-400/30 px-3 py-1.5 text-xs font-bold text-cyan-200">
                  {filteredLogs.length} / {allLogs.length} {t("eventos", "events")}
                </span>
                {allLogs.length > 0 && !confirmClearLogs && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearLogs(true)}
                    className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
                  >
                    {t("Vaciar logs", "Clear logs")}
                  </button>
                )}
                {allLogs.length > 0 && confirmClearLogs && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearAuditLogs}
                      className="rounded-xl border border-rose-500/60 bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-500"
                    >
                      {t("Confirmar vaciado", "Confirm clear")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearLogs(false)}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10"
                    >
                      {t("Cancelar", "Cancel")}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={t(
                  "Buscar usuario, módulo o detalle...",
                  "Search user, module or detail..."
                )}
                className="sm:col-span-2 rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <select
                value={auditActionFilter}
                onChange={(e) =>
                  setAuditActionFilter(
                    e.target.value as AuditActionType | "TODOS"
                  )
                }
                className="rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="TODOS">{t("Todas las acciones", "All actions")}</option>
                <option value="INGRESO">INGRESO</option>
                <option value="CIERRE_SESION">CIERRE DE SESIÓN</option>
                <option value="CREACION">CREACIÓN</option>
                <option value="MODIFICACION">MODIFICACIÓN</option>
                <option value="ELIMINACION">ELIMINACIÓN</option>
                <option value="EVALUACION">EVALUACIÓN</option>
              </select>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#070B14]/70 py-12 text-center text-xs text-slate-400">
                {t(
                  "No hay registros de auditoría que coincidan con el filtro.",
                  "No audit logs match the current filter."
                )}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[540px] overflow-y-auto rounded-2xl border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#070B14] text-[11px] uppercase tracking-wider text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="px-4 py-3">{t("Fecha y Hora", "Date & Time")}</th>
                      <th className="px-4 py-3">{t("Usuario", "User")}</th>
                      <th className="px-4 py-3">{t("Acción", "Action")}</th>
                      <th className="px-4 py-3">{t("Módulo", "Module")}</th>
                      <th className="px-4 py-3">{t("Detalle", "Detail")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 bg-[#070B14]/60">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.03]">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-300">
                          {new Date(log.timestamp).toLocaleString("es-VE")}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-white">{log.actorName}</p>
                          <p className="text-[10px] font-mono text-amber-300">
                            @{log.actorUsername} · {log.actorRole}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badgeClass(
                              log.action
                            )}`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-cyan-200">
                          {log.module}
                        </td>
                        <td className="px-4 py-3 text-slate-200 max-w-md">
                          {log.detail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* MODAL: Confirmación Segura de Eliminación de Atleta */}
      {deleteConfirmAth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmDeleteAthleteUser}
            className="w-full max-w-md rounded-2xl border border-rose-500/45 bg-[#0D1322] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300 text-lg font-black">
                !
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {t(
                    "¿Eliminar por completo al atleta?",
                    "Permanently delete this athlete?"
                  )}
                </h3>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  {t(
                    `Esta acción eliminará de forma permanente a ${deleteConfirmAth.fullName} (${deleteConfirmAth.athleteId}), incluyendo su usuario, perfil, pagos, solicitudes, asistencias y postulación.`,
                    `This will permanently delete ${deleteConfirmAth.fullName} (${deleteConfirmAth.athleteId}), including user account, profile, payments, requests, attendance and application.`
                  )}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#070B14] p-3 text-xs text-slate-300">
              <p>
                {t("Autorizando como:", "Authorizing as:")}{" "}
                <strong className="text-white">
                  {currentUser?.fullName ?? "Administrador"} (@
                  {currentUser?.username ?? "admin"})
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                {t(
                  "Ingresa la clave de tu perfil para autorizar la eliminación *",
                  "Enter your profile password to authorize deletion *"
                )}
              </label>
              <input
                type="password"
                required
                autoFocus
                value={deleteAuthPassword}
                onChange={(e) => {
                  setDeleteAuthPassword(e.target.value);
                  setDeleteAuthError(null);
                }}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
              />
            </div>

            {deleteAuthError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200">
                {deleteAuthError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmAth(null);
                  setDeleteAuthPassword("");
                  setDeleteAuthError(null);
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                {t("Cancelar", "Cancel")}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                {t("Autorizar y Eliminar Todo", "Authorize & Delete All")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Asignar Cita y Formulario */}
      {citaAppId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCita}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D1322] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-white">
              Asignar Cita de Prueba y Formulario
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  Fecha de cita *
                </label>
                <input
                  type="date"
                  required
                  value={citaDate}
                  onChange={(e) => setCitaDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  Hora *
                </label>
                <input
                  type="time"
                  required
                  value={citaTime}
                  onChange={(e) => setCitaTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white [color-scheme:dark]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Grupo / Sede asignada *
              </label>
              <select
                value={citaCategory}
                onChange={(e) => setCitaCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white"
              >
                {CHEER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Formulario de evaluación asignado *
              </label>
              <select
                value={citaFormId}
                onChange={(e) => setCitaFormId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white"
              >
                {state.forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCitaAppId(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Guardar Cita
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Formalizar Inscripción */}
      {formalizeAppId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleFormalizeSubmit}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D1322] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-white">
              Formalizar Inscripción del Atleta
            </h3>
            <p className="text-xs text-slate-400">
              Determina el grupo final. Al formalizar, se creará
              el perfil del atleta con su ID único, usuario (inicial + apellido)
              y clave provisional <strong className="text-amber-300">123456</strong>.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Grupo asignado *
              </label>
              <select
                value={formalizeCategory}
                onChange={(e) => setFormalizeCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white"
              >
                {CHEER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormalizeAppId(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Formalizar y Generar Usuario
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Crear Cobro de Torneo / Actividad Especial */}
      {specialChargeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSpecialChargeModalOpen(false)}
        >
          <form
            onSubmit={handleAddSpecialCharge}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-purple-500/40 bg-[#0D1322] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  {t("Crear Cobro de Torneo / Actividad Especial", "Create Tournament / Special Activity Fee")}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    "Los cobros creados aquí aparecerán automáticamente en el Método de Pago de los atletas.",
                    "Fees created here will automatically appear in the athletes' Payment Method module."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSpecialChargeModalOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  {t("Nombre del Torneo o Actividad *", "Tournament / Activity Name *")}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={chargeTitle}
                  onChange={(e) => setChargeTitle(e.target.value)}
                  placeholder="Ej. Inscripción Copa Nacional 2026"
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-purple-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  {t("Monto ($) *", "Amount ($) *")}
                </label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={chargeAmount}
                  onChange={(e) => setChargeAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-purple-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  {t("Fecha límite (opcional)", "Due date (optional)")}
                </label>
                <input
                  type="date"
                  value={chargeDueDate}
                  onChange={(e) => setChargeDueDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white [color-scheme:dark] focus:border-purple-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  {t("Descripción (opcional)", "Description (optional)")}
                </label>
                <input
                  type="text"
                  value={chargeDesc}
                  onChange={(e) => setChargeDesc(e.target.value)}
                  placeholder="Detalle de la actividad"
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-purple-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-200">
                {t("Alcance del Cobro (General o por Grupos)", "Fee Scope (General or by Groups)")}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setChargeTargetMode("general")}
                  className={`rounded-xl border py-2 px-3 text-xs font-bold transition cursor-pointer ${
                    chargeTargetMode === "general"
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                      : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                  }`}
                >
                  {t("General (Todos los grupos)", "General (All groups)")}
                </button>
                <button
                  type="button"
                  onClick={() => setChargeTargetMode("groups")}
                  className={`rounded-xl border py-2 px-3 text-xs font-bold transition cursor-pointer ${
                    chargeTargetMode === "groups"
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                      : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                  }`}
                >
                  {t("Grupos seleccionados", "Selected groups")}
                </button>
              </div>
              {chargeTargetMode === "groups" && (
                <div className="grid gap-1.5 sm:grid-cols-2 rounded-xl border border-white/10 bg-[#070B14] p-3 max-h-32 overflow-y-auto">
                  {Array.from(
                    new Set([
                      ...CHEER_CATEGORIES,
                      ...state.athletes.map((a) => a.category).filter(Boolean),
                    ])
                  ).map((grp) => {
                    const checked = chargeTargetGroups.includes(grp);
                    return (
                      <label
                        key={grp}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] cursor-pointer ${
                          checked
                            ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-100 font-semibold"
                            : "border-white/10 bg-[#0D1322] text-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setChargeTargetGroups((prev) =>
                              prev.includes(grp)
                                ? prev.filter((g) => g !== grp)
                                : [...prev, grp]
                            )
                          }
                          className="h-3.5 w-3.5 accent-cyan-400 rounded cursor-pointer"
                        />
                        <span className="truncate">{grp}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-200">
                {t("Modalidad de Pago del Evento / Actividad", "Event / Activity Payment Plan")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { val: 1, label: t("1 Pago (Completo)", "1 Payment (Full)") },
                    { val: 2, label: t("Hasta 2 Pagos", "Up to 2 Payments") },
                    { val: 3, label: t("Hasta 3 Pagos", "Up to 3 Payments") },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setChargeMaxInstallments(opt.val)}
                    className={`rounded-xl border py-2 px-2 text-xs font-bold transition cursor-pointer ${
                      chargeMaxInstallments === opt.val
                        ? "border-purple-400 bg-purple-500/25 text-purple-100"
                        : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 bg-[#0D1322] pt-3 pb-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => setSpecialChargeModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                {t("Cancelar", "Cancel")}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#7E3D97] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#914BAE] cursor-pointer"
              >
                + {t("Publicar Cobro para Atletas", "Publish Fee for Athletes")}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* MODAL: Pagos Pendientes por Confirmar */}
      {pendingPaymentsModalOpen && (() => {
        const pendingList = state.payments.filter((p) => p.status === "pendiente");
        const activePending =
          pendingList.find((p) => p.id === selectedPendingPaymentId) ??
          pendingList[0] ??
          null;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setPendingPaymentsModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-3xl border border-emerald-400/40 bg-[#0D1322] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <span className="inline-block rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    {t("Verificación Rápida de Pagos", "Quick Payment Verification")}
                  </span>
                  <h3 className="mt-1 text-lg font-extrabold text-white">
                    {t("Pagos Pendientes por Aprobar", "Pending Payments to Approve")} ({pendingList.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPaymentsModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {pendingList.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-bold text-emerald-300">
                    {t("Todos los pagos han sido verificados.", "All payments have been verified.")}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPendingPaymentsModalOpen(false)}
                    className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    {t("Cerrar", "Close")}
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-5">
                  {/* Lista de pagos pendientes */}
                  <div className="md:col-span-2 space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                    {pendingList.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPendingPaymentId(p.id)}
                        className={`w-full text-left rounded-xl border p-3 text-xs transition-all cursor-pointer ${
                          activePending?.id === p.id
                            ? "border-emerald-400 bg-emerald-500/15"
                            : "border-white/10 bg-[#070B14]/80 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">{p.athleteName}</span>
                          <span className="font-mono font-extrabold text-emerald-300">
                            ${p.amount.toFixed(2)}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-amber-300 mt-0.5">
                          {p.athleteId} · {p.method.replace("_", " ")}
                        </p>
                        {p.paymentConceptLabel && (
                          <p className="text-[10px] text-purple-200 truncate mt-0.5">
                            {p.paymentConceptLabel}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Detalle y botones Aprobar / Rechazar */}
                  {activePending && (
                    <div className="md:col-span-3 rounded-2xl border border-white/10 bg-[#070B14]/85 p-5 space-y-4 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-extrabold text-white">{activePending.athleteName}</p>
                          <p className="font-mono text-amber-300">{activePending.athleteId}</p>
                        </div>
                        <span className="font-mono text-xl font-black text-emerald-400">
                          ${activePending.amount.toFixed(2)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-[#0D1322] p-3">
                        <div>
                          <span className="block text-[10px] text-slate-400">{t("Concepto", "Concept")}</span>
                          <span className="font-bold text-purple-200">
                            {activePending.paymentConceptLabel || `Mensualidad ${activePending.monthKey}`}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400">{t("Método / Mes", "Method / Month")}</span>
                          <span className="font-bold text-white uppercase">
                            {activePending.method.replace("_", " ")} · {activePending.monthKey}
                          </span>
                        </div>
                        {activePending.bank && (
                          <div>
                            <span className="block text-[10px] text-slate-400">{t("Banco", "Bank")}</span>
                            <span className="font-semibold text-white">{activePending.bank}</span>
                          </div>
                        )}
                        {activePending.reference && (
                          <div>
                            <span className="block text-[10px] text-slate-400">{t("Referencia", "Reference")}</span>
                            <span className="font-mono font-bold text-emerald-300">{activePending.reference}</span>
                          </div>
                        )}
                        {activePending.documentId && (
                          <div>
                            <span className="block text-[10px] text-slate-400">{t("Cédula", "ID")}</span>
                            <span className="font-semibold text-white">{activePending.documentId}</span>
                          </div>
                        )}
                        {activePending.phone && (
                          <div>
                            <span className="block text-[10px] text-slate-400">{t("Teléfono", "Phone")}</span>
                            <span className="font-semibold text-white">{activePending.phone}</span>
                          </div>
                        )}
                      </div>

                      {activePending.notes && (
                        <p className="text-slate-300">
                          <strong className="text-slate-400">{t("Notas:", "Notes:")}</strong> {activePending.notes}
                        </p>
                      )}

                      {activePending.cashPhotoDataUrl && (
                        <div>
                          <p className="text-[11px] font-semibold text-amber-300 mb-1">
                            {t("Comprobante / Foto de Efectivo:", "Cash Photo Proof:")}
                          </p>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activePending.cashPhotoDataUrl}
                            alt={activePending.athleteName}
                            className="max-h-40 w-auto rounded-xl border border-white/15 object-contain"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => {
                            handleReviewPayment(activePending.id, "aprobado");
                            const nextItem = pendingList.find((x) => x.id !== activePending.id);
                            setSelectedPendingPaymentId(nextItem?.id ?? null);
                          }}
                          className="flex-1 rounded-xl bg-emerald-500 py-2.5 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          ✓ {t("Aprobar y Descontar", "Approve & Deduct")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleReviewPayment(activePending.id, "rechazado");
                            const nextItem = pendingList.find((x) => x.id !== activePending.id);
                            setSelectedPendingPaymentId(nextItem?.id ?? null);
                          }}
                          className="flex-1 rounded-xl border border-rose-500/45 bg-rose-500/15 py-2.5 px-4 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                        >
                          ✕ {t("Rechazar Pago", "Reject Payment")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {/* MODAL: Actividades / Torneos Activos */}
      {activeChargesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setActiveChargesModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl border border-purple-500/40 bg-[#0D1322] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  🏆 {t("Actividades / Torneos Activos", "Active Special Fees")} ({(state.specialCharges ?? []).length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    "Los cobros creados aquí aparecen automáticamente en el Método de Pago de los atletas.",
                    "Fees created here automatically appear in the athletes' Payment Method module."
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveChargesModalOpen(false);
                    setSpecialChargeModalOpen(true);
                  }}
                  className="rounded-xl bg-[#7E3D97] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#914BAE] cursor-pointer"
                >
                  + {t("Crear Cobro", "Create Fee")}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChargesModalOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {(state.specialCharges ?? []).length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                {t("No hay cobros extraordinarios activos.", "No active special fees.")}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 max-h-[58vh] overflow-y-auto pr-1">
                {(state.specialCharges ?? []).map((chg) => (
                  <div
                    key={chg.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-purple-500/25 bg-[#070B14]/85 p-3.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-white">{chg.title}</p>
                      {chg.description && (
                        <p className="text-[11px] text-slate-300">{chg.description}</p>
                      )}
                      {chg.dueDate && (
                        <p className="text-[10px] font-mono text-amber-300">
                          {t("Fecha límite:", "Due:")} {chg.dueDate}
                        </p>
                      )}
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          chg.allowInstallments
                            ? "bg-purple-500/20 text-purple-200"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {chg.allowInstallments
                          ? t(`Fraccionado: hasta ${chg.maxInstallments} pagos`, `Installments: up to ${chg.maxInstallments}`)
                          : t("Solo pago completo", "Full payment only")}
                      </span>
                      <p className="text-[10px] text-cyan-300 font-semibold pt-0.5">
                        {!chg.targetGroups ||
                        chg.targetGroups.length === 0 ||
                        chg.targetGroups.includes("GENERAL")
                          ? t("Alcance: General (Todos los grupos)", "Scope: General (All groups)")
                          : `${t("Grupos:", "Groups:")} ${chg.targetGroups.join(", ")}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-sm font-extrabold text-purple-200">
                        ${chg.amount.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSpecialCharge(chg.id)}
                        className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Comprobantes de Pago de Atletas (con buscador y filtro de estado) */}
      {paymentProofsModalOpen && (() => {
        const filteredProofs = state.payments.filter((p) => {
          const matchesStatus =
            paymentProofStatusFilter === "TODOS" || p.status === paymentProofStatusFilter;
          const q = paymentProofSearch.trim().toLowerCase();
          const matchesSearch =
            !q ||
            p.athleteName.toLowerCase().includes(q) ||
            p.athleteId.toLowerCase().includes(q) ||
            (p.reference || "").toLowerCase().includes(q) ||
            (p.bank || "").toLowerCase().includes(q) ||
            (p.paymentConceptLabel || "").toLowerCase().includes(q);
          return matchesStatus && matchesSearch;
        });

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setPaymentProofsModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-3xl border border-emerald-400/40 bg-[#0D1322] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-white">
                    🧾 {t("Comprobantes de Pago de Atletas", "Athlete Payment Proofs")} ({filteredProofs.length} / {state.payments.length})
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t(
                      "Busca por nombre, ID, referencia, banco o concepto y aprueba o rechaza comprobantes.",
                      "Search by name, ID, reference, bank or concept and approve or reject proofs."
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentProofsModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  autoFocus
                  value={paymentProofSearch}
                  onChange={(e) => setPaymentProofSearch(e.target.value)}
                  placeholder={t(
                    "Buscar atleta, ID, referencia, banco...",
                    "Search athlete, ID, reference, bank..."
                  )}
                  className="sm:col-span-2 rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <select
                  value={paymentProofStatusFilter}
                  onChange={(e) =>
                    setPaymentProofStatusFilter(
                      e.target.value as "TODOS" | "pendiente" | "aprobado" | "rechazado"
                    )
                  }
                  className="rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                >
                  <option value="TODOS">{t("Todos los estados", "All statuses")}</option>
                  <option value="pendiente">{t("Pendientes", "Pending")}</option>
                  <option value="aprobado">{t("Aprobados", "Approved")}</option>
                  <option value="rechazado">{t("Rechazados", "Rejected")}</option>
                </select>
              </div>

              {filteredProofs.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  {t(
                    "No se encontraron comprobantes con este filtro.",
                    "No payment proofs match this filter."
                  )}
                </p>
              ) : (
                <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                  {filteredProofs.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#070B14]/85 p-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">{p.athleteName}</span>
                          <span className="font-mono text-amber-300">{p.athleteId}</span>
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-200">
                            {p.method.replace("_", " ")} · {p.monthKey}
                          </span>
                          {p.paymentConceptLabel && (
                            <span className="rounded-md bg-purple-500/20 border border-purple-400/30 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                              {p.paymentConceptLabel}
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              p.status === "aprobado"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : p.status === "rechazado"
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-amber-400/20 text-amber-300"
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="text-emerald-300 font-extrabold text-sm">
                          ${p.amount.toFixed(2)}
                        </p>
                        {p.bank && (
                          <p className="text-slate-300">
                            Banco: {p.bank} · Ref: <span className="font-mono">{p.reference}</span> · Cédula: {p.documentId}
                            {p.phone ? ` · Tel: ${p.phone}` : ""}
                          </p>
                        )}
                        {p.cashPhotoDataUrl && (
                          <div className="pt-1">
                            <p className="text-[11px] text-amber-300 mb-1">Foto de efectivo adjunta:</p>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={p.cashPhotoDataUrl}
                              alt={`Efectivo ${p.athleteName}`}
                              className="h-24 w-auto rounded-lg border border-white/15 object-cover"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const ath = state.athletes.find(
                              (a) => a.athleteId === p.athleteId
                            );
                            generatePaymentReceiptPdf(p, ath?.category);
                          }}
                          className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                        >
                          📄 {t("Recibo PDF", "Receipt PDF")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ath = state.athletes.find(
                              (a) => a.athleteId === p.athleteId
                            );
                            generatePaymentReceiptPdf(p, ath?.category, { print: true });
                          }}
                          className="rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 cursor-pointer"
                        >
                          🖨️ {t("Imprimir", "Print")}
                        </button>
                        {p.status === "pendiente" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, "aprobado")}
                              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                            >
                              {t("Aprobar y Descontar", "Approve & Deduct")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, "rechazado")}
                              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                            >
                              {t("Rechazar", "Reject")}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* MODAL: Tarifas de Mensualidad e Inscripción por Grupo */}
      {groupFeesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setGroupFeesModalOpen(false)}
        >
          <form
            onSubmit={handleSaveGroupFees}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl border border-cyan-400/40 bg-[#0D1322] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="inline-block rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
                  {t("Configuración por Categoría", "Category Pricing")}
                </span>
                <h3 className="mt-1 text-lg font-extrabold text-white">
                  {t("Mensualidades e Inscripciones por Grupo", "Monthly & Enrollment Fees by Group")}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    "Cada atleta pagará automáticamente la mensualidad e inscripción correspondiente al grupo al que pertenece.",
                    "Each athlete will automatically be charged the monthly and enrollment fees for their assigned group."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGroupFeesModalOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {CHEER_CATEGORIES.map((cat) => {
                const draft = groupFeeDrafts[cat] ?? {
                  monthlyFee: String(state.monthlyFee || 30),
                  enrollmentFee: String(state.enrollmentFee ?? 30),
                };
                return (
                  <div
                    key={cat}
                    className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 rounded-2xl border border-white/10 bg-[#070B14]/85 p-3.5"
                  >
                    <div className="sm:col-span-6">
                      <p className="text-xs font-extrabold text-white">{cat}</p>
                      <p className="text-[10px] text-slate-400">
                        {state.athletes.filter((a) => a.category === cat).length}{" "}
                        {t("atleta(s)", "athlete(s)")}
                      </p>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-semibold text-emerald-300 mb-1">
                        {t("Mensualidad ($)", "Monthly ($)")}
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        required
                        value={draft.monthlyFee}
                        onChange={(e) =>
                          setGroupFeeDrafts((prev) => ({
                            ...prev,
                            [cat]: { ...draft, monthlyFee: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-white/15 bg-[#0D1322] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-semibold text-amber-300 mb-1">
                        {t("Inscripción ($)", "Enrollment ($)")}
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        required
                        value={draft.enrollmentFee}
                        onChange={(e) =>
                          setGroupFeeDrafts((prev) => ({
                            ...prev,
                            [cat]: { ...draft, enrollmentFee: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-amber-400/30 bg-[#0D1322] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setGroupFeesModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                {t("Cancelar", "Cancel")}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-cyan-400 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 cursor-pointer"
              >
                {t("Guardar Tarifas por Grupo", "Save Group Fees")}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* TAB: CARNET DE ENTRENADORES */}
      {activeTab === "carnet_entrenadores" && !isCoachOnly && (() => {
        const savedCarnets = state.coachCarnets ?? [];
        const selectedCarnet =
          savedCarnets.find((c) => c.id === selectedCoachCarnetId) ??
          savedCarnets.find(
            (c) => c.username.toLowerCase() === ccUsername.trim().toLowerCase()
          ) ??
          null;
        const previewCoach: CoachCarnetProfile = {
          id: selectedCarnet?.id ?? "preview-coach-carnet",
          username: ccUsername.trim().toLowerCase() || "entrenador",
          fullName: (ccFullName.trim() || selectedCarnet?.fullName || "NOMBRE DEL ENTRENADOR").toUpperCase(),
          roleTitle: ccRoleTitle.trim() || selectedCarnet?.roleTitle || "Entrenador",
          documentId: ccDocId.trim() || selectedCarnet?.documentId || "V-00.000.000",
          specialty: ccSpecialty.trim() || selectedCarnet?.specialty || "Porrismo · Niveles 1–5",
          bloodType: ccBloodType.trim() || selectedCarnet?.bloodType || "O+",
          phone: ccPhone.trim() || selectedCarnet?.phone || "0412-0000000",
          photoDataUrl: ccPhotoDataUrl || selectedCarnet?.photoDataUrl,
          coachCode: selectedCarnet?.coachCode ?? `SYN-STAFF-${String(savedCarnets.length + 1).padStart(3, "0")}`,
          createdAt: selectedCarnet?.createdAt ?? new Date().toISOString(),
        };

        const loadCarnetToForm = (carnet: CoachCarnetProfile) => {
          setSelectedCoachCarnetId(carnet.id);
          setCcUsername(carnet.username);
          setCcFullName(carnet.fullName);
          setCcRoleTitle(carnet.roleTitle);
          setCcDocId(carnet.documentId);
          setCcSpecialty(carnet.specialty);
          setCcBloodType(carnet.bloodType);
          setCcPhone(carnet.phone);
          setCcPhotoDataUrl(carnet.photoDataUrl ?? "");
        };

        return (
          <div className="grid gap-8 lg:grid-cols-2 items-start">
            <div className="space-y-6">
              <form
                onSubmit={handleSaveCoachCarnet}
                className="rounded-2xl border border-white/10 bg-[#0D1322] p-6 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-white">
                    Configurar Carnet de Entrenadores
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Genera y personaliza la credencial oficial con código QR para el cuerpo técnico y directivo.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Usuario del Sistema
                    </label>
                    <select
                      value={ccUsername}
                      onChange={(e) => {
                        const uname = e.target.value;
                        setCcUsername(uname);
                        const existing = savedCarnets.find(
                          (c) => c.username.toLowerCase() === uname.toLowerCase()
                        );
                        if (existing) {
                          loadCarnetToForm(existing);
                        } else {
                          const sysUser = (state.systemUsers ?? []).find(
                            (u) => u.username.toLowerCase() === uname.toLowerCase()
                          );
                          setSelectedCoachCarnetId(null);
                          setCcFullName(sysUser?.fullName ?? "");
                          setCcRoleTitle(sysUser?.role ?? "Entrenador");
                          setCcPhotoDataUrl("");
                        }
                      }}
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    >
                      {(state.systemUsers ?? []).map((u) => (
                        <option key={u.username} value={u.username}>
                          {u.fullName} (@{u.username})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Nombre Completo (en carnet)
                    </label>
                    <input
                      type="text"
                      required
                      value={ccFullName}
                      onChange={(e) => setCcFullName(e.target.value)}
                      placeholder="Ej. FELIX MENDOZA"
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Cargo / Rol
                    </label>
                    <input
                      type="text"
                      value={ccRoleTitle}
                      onChange={(e) => setCcRoleTitle(e.target.value)}
                      placeholder="Ej. Entrenador Principal"
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Cédula / Documento
                    </label>
                    <input
                      type="text"
                      value={ccDocId}
                      onChange={(e) => setCcDocId(e.target.value)}
                      placeholder="Ej. V-24.123.456"
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Especialidad / Área
                    </label>
                    <input
                      type="text"
                      value={ccSpecialty}
                      onChange={(e) => setCcSpecialty(e.target.value)}
                      placeholder="Porrismo · Niveles 1–5"
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Tipo de Sangre
                    </label>
                    <input
                      type="text"
                      value={ccBloodType}
                      onChange={(e) => setCcBloodType(e.target.value)}
                      placeholder="O+"
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Teléfono de Contacto
                    </label>
                    <input
                      type="text"
                      value={ccPhone}
                      onChange={(e) => setCcPhone(e.target.value)}
                      placeholder="0412-0000000"
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Foto del Entrenador
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoachCarnetPhotoUpload}
                      className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-400/20 file:px-3 file:py-1 file:text-xs file:font-bold file:text-cyan-200 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-cyan-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 cursor-pointer"
                  >
                    Guardar Carnet de Entrenador
                  </button>
                </div>
              </form>

              <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Carnets Configurados ({savedCarnets.length})
                </h3>
                {savedCarnets.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Aún no hay carnets de entrenadores guardados. Completa el formulario y guarda el primero.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedCarnets.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {c.fullName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {c.roleTitle} · @{c.username} · {c.coachCode}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => loadCarnetToForm(c)}
                            className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                          >
                            Ver / Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCoachCarnet(c)}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0D1322] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">
                  Vista Previa del Carnet
                </h3>
                <span className="rounded-full border border-cyan-400/30 bg-cyan-500/15 px-3 py-1 text-[11px] font-bold text-cyan-200">
                  {previewCoach.coachCode}
                </span>
              </div>
              <CoachCarnet coach={previewCoach} />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
