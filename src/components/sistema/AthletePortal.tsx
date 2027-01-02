"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  AthletePayment,
  AthleteProfile,
  DropRequest,
  MaterialRequest,
  MaterialType,
  PaymentMethod,
  SynergiaState,
  ZelleRequest,
  appendAuditLog,
  calculateAge,
  createRecordId,
  getAthletePaymentStatus,
  getCurrentMonthKey,
  getGroupFees,
  saveSynergiaState,
  syncSynergiaStateFromServer,
} from "@/lib/synergia-store";
import {
  generateAthleteConstanciaPdf,
  generateAthleteProfilePdf,
  generatePaymentReceiptPdf,
} from "@/lib/pdf-report";
import { AthleteCarnet } from "@/components/AthleteCarnet";
import { useDevice } from "@/components/DeviceContext";
import { useI18n } from "@/components/I18nContext";

interface AthletePortalProps {
  athlete: AthleteProfile;
  state: SynergiaState;
  onStateChange: (next: SynergiaState) => void;
  onUpdateAthlete: (updated: AthleteProfile) => void;
  onLogout: () => void;
}

type AthleteTab =
  | "perfil"
  | "carnet"
  | "pagos"
  | "solicitudes"
  | "agenda"
  | "asistencia";

const BLOOD_TYPES = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
const MATERIAL_TYPES: MaterialType[] = [
  "Uniforme",
  "Zapatos",
  "Lazos",
  "Otro material",
];

export function AthletePortal({
  athlete,
  state,
  onStateChange,
  onUpdateAthlete,
  onLogout,
}: AthletePortalProps) {
  const { isMobile } = useDevice();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<AthleteTab>("perfil");
  const [athleteFlyerModal, setAthleteFlyerModal] = useState<{
    title: string;
    url: string;
  } | null>(null);

  // Cambio de clave obligatorio si tiene clave provisional
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passError, setPassError] = useState<string | null>(null);

  // Formulario oficial de formalización del atleta
  const [fullName, setFullName] = useState(athlete.fullName);
  const [birthDate, setBirthDate] = useState(athlete.birthDate);
  const [age, setAge] = useState(String(athlete.age || ""));
  const [documentId, setDocumentId] = useState(athlete.documentId || "");
  const [bloodType, setBloodType] = useState(athlete.bloodType || "O+");
  const [hasMedicalCondition, setHasMedicalCondition] = useState<boolean>(
    Boolean(athlete.hasMedicalCondition)
  );
  const [medicalConditionDetail, setMedicalConditionDetail] = useState(
    athlete.medicalConditionDetail || ""
  );
  const [hasAllergies, setHasAllergies] = useState(athlete.hasAllergies);
  const [allergiesDetail, setAllergiesDetail] = useState(
    athlete.allergiesDetail
  );
  const [repName, setRepName] = useState(
    athlete.repName || (!athlete.isMinor ? athlete.fullName : "")
  );
  const [repDocumentId, setRepDocumentId] = useState(
    athlete.repDocumentId || (!athlete.isMinor ? athlete.documentId : "")
  );
  const [repPhone, setRepPhone] = useState(
    athlete.repPhone || athlete.phone || ""
  );
  const [repSecondaryPhone, setRepSecondaryPhone] = useState(
    athlete.repSecondaryPhone || athlete.emergencyPhone || ""
  );
  const [clubJoinDate, setClubJoinDate] = useState(
    athlete.clubJoinDate || athlete.formalizedAt.slice(0, 10)
  );
  const [homeAddress, setHomeAddress] = useState(athlete.homeAddress);
  const [photoDataUrl, setPhotoDataUrl] = useState(athlete.photoDataUrl);
  const [athleteIdDocName, setAthleteIdDocName] = useState(
    athlete.athleteIdDocName || ""
  );
  const [athleteIdDocDataUrl, setAthleteIdDocDataUrl] = useState(
    athlete.athleteIdDocDataUrl || ""
  );
  const [repIdDocName, setRepIdDocName] = useState(athlete.repIdDocName || "");
  const [repIdDocDataUrl, setRepIdDocDataUrl] = useState(
    athlete.repIdDocDataUrl || ""
  );
  const [acceptedTerms, setAcceptedTerms] = useState(
    Boolean(athlete.acceptedTerms)
  );
  const [acceptedWaiver, setAcceptedWaiver] = useState(
    Boolean(athlete.acceptedWaiver)
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedSuccess, setSavedSuccess] = useState(false);

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  // Módulo de Pagos state
  const currentMonth = getCurrentMonthKey();
  const { monthlyFee: athleteMonthlyFee, enrollmentFee: athleteEnrollmentFee } =
    getGroupFees(state, athlete.category);
  const [paymentConcept, setPaymentConcept] = useState<
    "mensualidad" | "inscripcion" | "solicitud_material" | "actividad_especial"
  >("mensualidad");
  const [showEnrollmentNoticeModal, setShowEnrollmentNoticeModal] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const [selectedChargeId, setSelectedChargeId] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("pago_movil");
  const [payMonth, setPayMonth] = useState(currentMonth);
  const [payAmount, setPayAmount] = useState(String(athleteMonthlyFee));
  const [payBank, setPayBank] = useState("");
  const [payReference, setPayReference] = useState("");
  const [payDocId, setPayDocId] = useState(athlete.documentId || "");
  const [payPhone, setPayPhone] = useState(athlete.phone || "");
  const [payCashPhoto, setPayCashPhoto] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [paySuccess, setPaySuccess] = useState<string | null>(null);
  const [payPlan, setPayPlan] = useState<"completo" | "abono">("completo");
  const [selectedInstallmentNumber, setSelectedInstallmentNumber] = useState<number>(1);

  // Ventana flotante de Métodos de Pago (Pago Móvil, Efectivo, Zelle, Binance)
  const [showPaymentMethodsModal, setShowPaymentMethodsModal] = useState(false);
  const [modalPaymentTab, setModalPaymentTab] = useState<
    "pago_movil" | "efectivo" | "zelle" | "binance"
  >("pago_movil");
  const [copiedPagoMovil, setCopiedPagoMovil] = useState(false);
  const [copiedBinanceField, setCopiedBinanceField] = useState<"email" | "id" | null>(null);
  const [copiedZelleEmailId, setCopiedZelleEmailId] = useState<string | null>(null);
  const [zelleCustomMessage, setZelleCustomMessage] = useState("");
  const [zelleSentFeedback, setZelleSentFeedback] = useState<string | null>(null);
  const cashVideoRef = useRef<HTMLVideoElement | null>(null);
  const cashStreamRef = useRef<MediaStream | null>(null);
  const [cashCameraActive, setCashCameraActive] = useState(false);
  const [cashCameraError, setCashCameraError] = useState<string | null>(null);

  // Módulo de Solicitudes state
  const [reqType, setReqType] = useState<MaterialType>("Uniforme");
  const [reqDetail, setReqDetail] = useState("");
  const [reqQty, setReqQty] = useState("1");
  const [reqNotes, setReqNotes] = useState("");
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  // Solicitud de baja del atleta
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [dropPassword, setDropPassword] = useState("");
  const [dropReason, setDropReason] = useState("");
  const [dropError, setDropError] = useState<string | null>(null);
  const [dropSentMsg, setDropSentMsg] = useState<string | null>(null);

  function commitState(next: SynergiaState) {
    saveSynergiaState(next);
    onStateChange(next);
  }

  function handleRequestAthleteDrop(e: FormEvent) {
    e.preventDefault();
    setDropError(null);
    if (dropPassword.trim() !== athlete.password.trim()) {
      setDropError(
        t(
          "Contraseña incorrecta. Ingresa tu clave de usuario para confirmar.",
          "Incorrect password. Enter your user password to confirm."
        )
      );
      return;
    }

    const existingPending = (state.dropRequests ?? []).some(
      (d) => d.athleteId === athlete.athleteId && d.status === "pendiente"
    );
    if (existingPending) {
      setDropModalOpen(false);
      setDropSentMsg(
        t(
          "Ya existe una solicitud de baja pendiente enviada al Administrador.",
          "A drop request is already pending review by the Administrator."
        )
      );
      return;
    }

    const newReq: DropRequest = {
      id: createRecordId("baja"),
      athleteId: athlete.athleteId,
      athleteName: athlete.fullName,
      category: athlete.category,
      reason: dropReason.trim() || undefined,
      requestedAt: new Date().toISOString(),
      status: "pendiente",
    };

    const nextState = appendAuditLog(
      {
        ...state,
        dropRequests: [newReq, ...(state.dropRequests ?? [])],
      },
      {
        actorUsername: athlete.username,
        actorName: athlete.fullName,
        actorRole: "Atleta (Estándar)",
        action: "MODIFICACION",
        module: "Perfil del Atleta",
        detail: `Solicitud de baja enviada al Administrador (${athlete.athleteId}).`,
      }
    );
    commitState(nextState);
    setDropModalOpen(false);
    setDropPassword("");
    setDropReason("");
    setDropSentMsg(
      t(
        "Solicitud de baja enviada al perfil Administrador. El administrador procederá con la eliminación definitiva de tu usuario.",
        "Drop request sent to the Administrator profile. The administrator will proceed with permanent account removal."
      )
    );
  }

  useEffect(() => {
    syncSynergiaStateFromServer()
      .then((synced) => {
        if (synced._updatedAt !== state._updatedAt) {
          onStateChange(synced);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  function stopCashCamera() {
    if (cashStreamRef.current) {
      cashStreamRef.current.getTracks().forEach((track) => track.stop());
      cashStreamRef.current = null;
    }
    if (cashVideoRef.current) {
      cashVideoRef.current.srcObject = null;
    }
    setCashCameraActive(false);
  }

  useEffect(() => {
    if (!showPaymentMethodsModal || modalPaymentTab !== "efectivo") {
      stopCashCamera();
    }
  }, [showPaymentMethodsModal, modalPaymentTab]);

  useEffect(() => {
    return () => {
      if (cashStreamRef.current) {
        cashStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (cashCameraActive && cashVideoRef.current && cashStreamRef.current) {
      cashVideoRef.current.srcObject = cashStreamRef.current;
      cashVideoRef.current.play().catch(() => {});
    }
  }, [cashCameraActive]);

  async function startCashCamera() {
    setCashCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCashCameraError(
        t(
          "Tu navegador no permite abrir la cámara directamente. Usa el botón de seleccionar/tomar foto.",
          "Your browser does not support direct camera access. Use the file/camera button below."
        )
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      cashStreamRef.current = stream;
      setCashCameraActive(true);
    } catch {
      setCashCameraError(
        t(
          "No se pudo acceder a la cámara. Verifica los permisos o sube la foto del billete.",
          "Could not access camera. Check permissions or upload the bill photo."
        )
      );
    }
  }

  function captureBillPhoto() {
    const video = cashVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setPayCashPhoto(dataUrl);
    setPayMethod("efectivo");
    stopCashCamera();
  }

  async function copyTextToClipboard(text: string) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  async function handleCopyPagoMovil() {
    const payload = ["0102", "25527785", "0424-1535062"].join("\n");
    await copyTextToClipboard(payload);
    setPayMethod("pago_movil");
    setPayBank("Banco de Venezuela");
    setCopiedPagoMovil(true);
    setTimeout(() => setCopiedPagoMovil(false), 2500);
  }

  async function handleCopyBinance(field: "email" | "id") {
    const payload = field === "email" ? "danimanza.96@gmail.com" : "727231581";
    await copyTextToClipboard(payload);
    setPayMethod("binance");
    setPayBank("Binance");
    setCopiedBinanceField(field);
    setTimeout(() => setCopiedBinanceField(null), 2500);
  }

  function handleRequestZelleEmail() {
    setZelleSentFeedback(null);
    const newZelleReq: ZelleRequest = {
      id: createRecordId("zelle"),
      athleteId: athlete.athleteId,
      athleteName: athlete.fullName,
      category: athlete.category,
      message:
        zelleCustomMessage.trim() ||
        `Solicitud de correo Zelle para pago de ${athlete.fullName} (${athlete.category}) - Mes ${payMonth}.`,
      status: "pendiente",
      createdAt: new Date().toISOString(),
    };
    commitState({
      ...state,
      zelleRequests: [newZelleReq, ...(state.zelleRequests ?? [])],
    });
    setPayMethod("zelle");
    setPayBank("Zelle");
    setZelleCustomMessage("");
    setZelleSentFeedback(
      t(
        "Solicitud enviada al Administrador / Entrenador. Cuando respondan con el correo Zelle, aparecerá aquí.",
        "Request sent to Administrator / Coach. Once they reply with the Zelle email, it will appear here."
      )
    );
  }

  function handleCashPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPayCashPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    setPaySuccess(null);

    if (payMethod === "efectivo" && !payCashPhoto) {
      return;
    }

    const selectedCharge = (state.specialCharges ?? []).find(
      (c) => c.id === selectedChargeId
    );
    const maxInst: 1 | 2 | 3 =
      payPlan === "abono"
        ? paymentConcept === "actividad_especial" && selectedCharge?.maxInstallments
          ? selectedCharge.maxInstallments
          : 2
        : 1;

    let conceptLabel = `Mensualidad ${payMonth}${payPlan === "abono" ? " (Abono)" : " (Completo)"}`;
    if (paymentConcept === "inscripcion") {
      conceptLabel = `Inscripción (Aparte de mensualidad) · ${payMonth}`;
    } else if (paymentConcept === "solicitud_material") {
      const targetReq = myRequests.find((r) => r.id === selectedRequestId);
      conceptLabel = targetReq
        ? `Material: ${targetReq.itemType} (${targetReq.detail})`
        : "Pago de Solicitud de Material";
    } else if (paymentConcept === "actividad_especial") {
      conceptLabel = selectedCharge
        ? `Actividad: ${selectedCharge.title}${
            payPlan === "abono" ? ` (Cuota ${selectedInstallmentNumber}/${maxInst})` : " (Completo)"
          }`
        : "Actividad / Torneo";
    }

    const newPayment: AthletePayment = {
      id: createRecordId("pay"),
      athleteId: athlete.athleteId,
      athleteName: athlete.fullName,
      monthKey: payMonth,
      method: payMethod,
      amount: Math.max(1, Number(payAmount) || athleteMonthlyFee),
      bank: payMethod !== "efectivo" ? payBank.trim() : undefined,
      reference: payMethod !== "efectivo" ? payReference.trim() : undefined,
      documentId: payMethod !== "efectivo" ? payDocId.trim() : undefined,
      phone: payMethod === "pago_movil" ? payPhone.trim() : undefined,
      cashPhotoDataUrl: payMethod === "efectivo" ? payCashPhoto : undefined,
      notes: payNotes.trim(),
      status: "pendiente",
      createdAt: new Date().toISOString(),
      paymentConcept,
      paymentConceptLabel: conceptLabel,
      relatedRequestId:
        paymentConcept === "solicitud_material" ? selectedRequestId : undefined,
      relatedChargeId:
        paymentConcept === "actividad_especial" ? selectedChargeId : undefined,
      paymentPlan: payPlan,
      installmentTotal: maxInst,
      installmentNumber: payPlan === "abono" ? selectedInstallmentNumber : 1,
    };

    commitState({
      ...state,
      payments: [newPayment, ...state.payments],
    });

    setPayBank("");
    setPayReference("");
    setPayCashPhoto("");
    setPayNotes("");
    setPaySuccess(
      t(
        "Pago registrado correctamente. Queda pendiente de verificación y aprobación por los entrenadores.",
        "Payment registered successfully. Pending verification and approval by coaches."
      )
    );
  }

  function handleSubmitRequest(e: FormEvent) {
    e.preventDefault();
    setReqSuccess(null);

    const newReq: MaterialRequest = {
      id: `req-${Date.now()}`,
      athleteId: athlete.athleteId,
      athleteName: athlete.fullName,
      category: athlete.category,
      itemType: reqType,
      detail: reqDetail.trim(),
      quantity: Math.max(1, Number(reqQty) || 1),
      notes: reqNotes.trim(),
      status: "pendiente",
      createdAt: new Date().toISOString(),
    };

    commitState({
      ...state,
      materialRequests: [newReq, ...state.materialRequests],
    });

    setReqDetail("");
    setReqQty("1");
    setReqNotes("");
    setReqSuccess(
      t(
        "Solicitud enviada a los entrenadores correctamente.",
        "Request sent to coaches successfully."
      )
    );
  }

  function handleMarkNotificationRead(notifId: string) {
    commitState({
      ...state,
      paymentNotifications: state.paymentNotifications.map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    });
  }

  function handleMarkEventNoticeRead(evNotifId: string) {
    commitState({
      ...state,
      eventNotifications: state.eventNotifications.map((n) =>
        n.id === evNotifId
          ? {
              ...n,
              readByAthleteIds: n.readByAthleteIds.includes(athlete.athleteId)
                ? n.readByAthleteIds
                : [...n.readByAthleteIds, athlete.athleteId],
            }
          : n
      ),
    });
  }

  function handlePasswordChange(e: FormEvent) {
    e.preventDefault();
    setPassError(null);
    if (newPass.length < 6) {
      setPassError("La nueva clave debe tener al menos 6 caracteres.");
      return;
    }
    if (newPass === "123456") {
      setPassError("Debes elegir una clave distinta a la provisional (123456).");
      return;
    }
    if (newPass !== confirmPass) {
      setPassError("Las contraseñas no coinciden.");
      return;
    }
    onUpdateAthlete({
      ...athlete,
      password: newPass,
      mustChangePassword: false,
    });
  }

  function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoDataUrl(reader.result);
        clearFieldError("photoDataUrl");
      }
    };
    reader.readAsDataURL(file);
  }

  function handleDocUpload(
    e: ChangeEvent<HTMLInputElement>,
    target: "athleteDoc" | "repDoc"
  ) {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFileError("El archivo supera el tamaño máximo permitido de 10 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        if (target === "athleteDoc") {
          setAthleteIdDocName(file.name);
          setAthleteIdDocDataUrl(reader.result);
          clearFieldError("athleteIdDocDataUrl");
        } else {
          setRepIdDocName(file.name);
          setRepIdDocDataUrl(reader.result);
          clearFieldError("repIdDocDataUrl");
        }
      }
    };
    reader.readAsDataURL(file);
  }

  function handleBirthDateChange(val: string) {
    setBirthDate(val);
    const calc = calculateAge(val);
    if (calc !== null) setAge(String(calc));
  }

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setFileError(null);
    setSavedSuccess(false);

    const errors: Record<string, string> = {};
    if (!fullName.trim()) {
      errors.fullName = "Nombre Completo y Apellido del Deportista";
    }
    if (!birthDate.trim()) {
      errors.birthDate = "Fecha de Nacimiento";
    }
    if (!age.trim() || Number(age) < 1) {
      errors.age = "Edad";
    }
    if (hasMedicalCondition && !medicalConditionDetail.trim()) {
      errors.medicalConditionDetail = "Detalle de condición médica o lesión";
    }
    if (hasAllergies && !allergiesDetail.trim()) {
      errors.allergiesDetail = "Detalle de medicamentos a los que es alérgico";
    }
    if (!repName.trim()) {
      errors.repName = "Nombre y apellido del Representante";
    }
    if (!repDocumentId.trim()) {
      errors.repDocumentId = "Cédula de Identidad del Representante";
    }
    if (!clubJoinDate.trim()) {
      errors.clubJoinDate = "Fecha de Ingreso al Club";
    }
    if (!repPhone.trim()) {
      errors.repPhone = "Número de Contacto Principal";
    }
    if (!repSecondaryPhone.trim()) {
      errors.repSecondaryPhone = "Número de Contacto Secundario";
    }
    if (!homeAddress.trim()) {
      errors.homeAddress = "Dirección de vivienda del atleta";
    }
    if (!athleteIdDocDataUrl) {
      errors.athleteIdDocDataUrl =
        "Foto partida de nacimiento o cédula del deportista";
    }
    if (!photoDataUrl) {
      errors.photoDataUrl = "Foto tipo carnet del deportista (fondo blanco)";
    }
    if (!repIdDocDataUrl) {
      errors.repIdDocDataUrl = "Foto cédula del representante";
    }
    if (!acceptedTerms) {
      errors.acceptedTerms = "Aceptar Términos y Condiciones";
    }
    if (!acceptedWaiver) {
      errors.acceptedWaiver = "Aceptar Relevo de Responsabilidad";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFileError(
        `No se pudo guardar aún. Faltan ${Object.keys(errors).length} campo(s) obligatorio(s) marcados en rojo.`
      );
      const firstKey = Object.keys(errors)[0];
      if (typeof document !== "undefined") {
        document
          .getElementById(`field-${firstKey}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    setFieldErrors({});
    const parsedAge = Math.max(1, Number(age) || athlete.age || 10);
    onUpdateAthlete({
      ...athlete,
      fullName: fullName.trim().toUpperCase(),
      birthDate,
      age: parsedAge,
      isMinor: parsedAge < 18,
      documentId: documentId.trim(),
      bloodType,
      hasMedicalCondition,
      medicalConditionDetail: hasMedicalCondition
        ? medicalConditionDetail.trim()
        : "",
      hasAllergies,
      allergiesDetail: hasAllergies ? allergiesDetail.trim() : "",
      medications: hasMedicalCondition ? medicalConditionDetail.trim() : "Ninguno",
      medicalNotes: hasMedicalCondition ? medicalConditionDetail.trim() : "",
      repName: repName.trim(),
      repDocumentId: repDocumentId.trim(),
      repPhone: repPhone.trim(),
      repSecondaryPhone: repSecondaryPhone.trim(),
      emergencyContact: repName.trim(),
      emergencyPhone: repSecondaryPhone.trim() || repPhone.trim(),
      homeAddress: homeAddress.trim(),
      clubJoinDate,
      photoDataUrl,
      athleteIdDocName,
      athleteIdDocDataUrl,
      repIdDocName,
      repIdDocDataUrl,
      acceptedTerms,
      acceptedWaiver,
      profileCompleted: true,
    });
    setSavedSuccess(true);
    const hasEnrollmentPayment = state.payments.some(
      (p) =>
        p.athleteId === athlete.athleteId &&
        p.paymentConcept === "inscripcion" &&
        (p.status === "aprobado" || p.status === "pendiente")
    );
    if (!hasEnrollmentPayment) {
      setShowEnrollmentNoticeModal(true);
    }
  }

  if (athlete.mustChangePassword) {
    return (
      <div className="mx-auto max-w-md py-16 px-4">
        <div className="rounded-3xl border border-amber-400/30 bg-[#0D1322] p-8 shadow-2xl space-y-5">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Primer Ingreso · Cambio de Clave Obligatorio
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-white">
              Hola, {athlete.fullName}
            </h1>
            <p className="mt-2 text-xs text-slate-300">
              Ingresaste con tu clave provisional (<strong>123456</strong>).
              Por seguridad, debes crear tu nueva contraseña personal para
              continuar a tu perfil.
            </p>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Nueva contraseña *
              </label>
              <input
                type="password"
                required
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                Confirmar nueva contraseña *
              </label>
              <input
                type="password"
                required
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Repite tu nueva contraseña"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            {passError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {passError}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Actualizar Clave e Ir a Mi Perfil
            </button>
          </form>
        </div>
      </div>
    );
  }

  const myPayments = state.payments.filter(
    (p) => p.athleteId === athlete.athleteId
  );
  const myRequests = state.materialRequests.filter(
    (r) => r.athleteId === athlete.athleteId
  );
  const unreadNotifs = state.paymentNotifications.filter(
    (n) => n.athleteId === athlete.athleteId && !n.read
  );
  const unreadEventNotices = state.eventNotifications.filter(
    (ev) =>
      !ev.readByAthleteIds.includes(athlete.athleteId) &&
      (ev.targetCategories.includes("TODAS") ||
        ev.targetCategories.includes(athlete.category))
  );

  return (
    <div
      className={`mx-auto max-w-5xl space-y-6 ${
        isMobile ? "px-3 py-5" : "px-4 py-8 sm:px-6 lg:px-8"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-white/10 bg-[#0D1322] p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              {t("Portal Exclusivo del Atleta · SYNERGIA ALL STARS", "Exclusive Athlete Portal · SYNERGIA ALL STARS")}
            </span>
            <span className="rounded-md border border-[#9D5BB8]/45 bg-[#7E3D97]/25 px-2 py-0.5 text-[10px] font-bold text-purple-200">
              {t("Usuario Estándar", "Standard User")}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold text-white">
            {athlete.fullName}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            ID Oficial:{" "}
            <strong className="font-mono text-amber-300">
              {athlete.athleteId}
            </strong>{" "}
            · Usuario: <strong className="font-mono">{athlete.username}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
        >
          {t("Cerrar Sesión", "Sign Out")}
        </button>
      </div>

      {/* Notificaciones de pago pendiente enviadas por entrenadores */}
      {unreadNotifs.length > 0 && (
        <div className="space-y-2">
          {unreadNotifs.map((notif) => (
            <div
              key={notif.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 text-xs text-rose-100"
            >
              <div>
                <p className="font-extrabold uppercase tracking-wider text-rose-300">
                  {t("Aviso de Pago Pendiente", "Pending Payment Notice")} · {notif.monthKey}
                </p>
                <p className="mt-1 text-sm text-white">{notif.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("pagos")}
                  className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {t("Ir a Pagar", "Go to Pay")}
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkNotificationRead(notif.id)}
                  className="rounded-xl border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  {t("Entendido", "Dismiss")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Avisos y Recordatorios de Eventos para la categoría del atleta */}
      {unreadEventNotices.length > 0 && (
        <div className="space-y-2.5">
          {unreadEventNotices.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#00B7A4]/45 bg-[#00B7A4]/15 p-4 text-xs text-slate-100"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold uppercase tracking-wider text-[#4CE4D4]">
                    {t("Aviso de Evento", "Event Notice")} · {ev.eventDate}
                  </span>
                  <span className="rounded-md bg-[#7E3D97]/40 px-2 py-0.5 text-[10px] font-bold text-purple-100">
                    {t(
                      `Recordatorio (${ev.reminderDaysBefore} días antes)`,
                      `Reminder (${ev.reminderDaysBefore} days before)`
                    )}
                  </span>
                </div>
                <p className="text-sm font-bold text-white">{ev.eventTitle}</p>
                <p className="text-slate-200">
                  {ev.eventTime} · {ev.eventLocation}
                </p>
                {ev.message && <p className="text-slate-300">{ev.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => handleMarkEventNoticeRead(ev.id)}
                className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
              >
                {t("Entendido", "Got it")}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Botones ordenados de módulos exclusivos del atleta */}
      {(() => {
        const payStatus = getAthletePaymentStatus(state, athlete);
        return payStatus.isSuspended ? (
          <div className="rounded-2xl border border-rose-500/50 bg-rose-500/20 p-4 text-xs text-rose-100">
            <p className="text-sm font-extrabold text-rose-200">
              {t(
                "ATLETA SUSPENDIDO DE PRÁCTICAS (3 MESES EN MORA)",
                "ATHLETE SUSPENDED FROM PRACTICE (3 MONTHS OVERDUE)"
              )}
            </p>
            <p className="mt-1">
              {t(
                `Tienes 3 meses consecutivos pendientes hasta ${payStatus.currentMonth}. Tu asistencia será rechazada hasta cancelar la totalidad de tu mora en el Módulo de Pagos.`,
                `You have 3 consecutive unpaid months up to ${payStatus.currentMonth}. Attendance will be rejected until full overdue balance is paid in the Payments Module.`
              )}
            </p>
          </div>
        ) : null;
      })()}

      {athlete.profileCompleted &&
        !state.payments.some(
          (p) =>
            p.athleteId === athlete.athleteId &&
            p.paymentConcept === "inscripcion" &&
            p.status === "aprobado"
        ) && (() => {
          const pendingEnroll = state.payments.some(
            (p) =>
              p.athleteId === athlete.athleteId &&
              p.paymentConcept === "inscripcion" &&
              p.status === "pendiente"
          );
          return (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-amber-400/10 p-4 text-xs text-amber-100">
              <div>
                <p className="text-sm font-extrabold text-amber-300">
                  {pendingEnroll
                    ? t(
                        "Pago de Inscripción en verificación",
                        "Enrollment payment pending verification"
                      )
                    : t(
                        `Debes cancelar tu Inscripción ($${athleteEnrollmentFee.toFixed(2)}) — Aparte de la mensualidad`,
                        `Enrollment Fee Due ($${athleteEnrollmentFee.toFixed(2)}) — Separate from monthly fee`
                      )}
                </p>
                <p className="mt-0.5 text-amber-100/90">
                  {pendingEnroll
                    ? t(
                        "Tu pago de inscripción fue registrado y está pendiente de aprobación por el administrador/entrenador.",
                        "Your enrollment payment was submitted and is awaiting approval."
                      )
                    : t(
                        "Este ítem de inscripción es adicional y aparte de tu mensualidad regular.",
                        "This enrollment fee is an additional item separate from your regular monthly fee."
                      )}
                </p>
              </div>
              {!pendingEnroll && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("pagos");
                    setPaymentConcept("inscripcion");
                    setPayAmount(String(athleteEnrollmentFee));
                    setShowPaymentMethodsModal(true);
                  }}
                  className="shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  {t("Pagar Inscripción", "Pay Enrollment")}
                </button>
              )}
            </div>
          );
        })()}

      {!athlete.profileCompleted ? (
        <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-xs text-amber-100">
          <p className="text-sm font-extrabold text-amber-300">
            {t(
              "Paso Obligatorio: Formaliza tu Inscripción por Primera Vez",
              "Required Step: Formalize Your First-Time Registration"
            )}
          </p>
          <p className="mt-1">
            {t(
              "Completa los datos faltantes del formulario, adjunta tu foto tipo carnet en fondo blanco y acepta los Términos y Relevo para habilitar tu Carnet, Método de Pago, Solicitudes de Materiales y Agenda de Eventos.",
              "Complete the missing form details, attach your white-background ID photo and accept the Terms & Waiver to unlock your ID Card, Payments, Material Requests and Events Agenda."
            )}
          </p>
        </div>
      ) : (
        <div
          className={`gap-3.5 ${
            isMobile ? "grid grid-cols-1" : "grid grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {(
            [
              {
                key: "perfil",
                title: t("Perfil del Atleta", "Athlete Profile"),
                subtitle: t("Ficha oficial y reporte PDF", "Official sheet & PDF report"),
                badge: 0,
                gradient: "from-[#065F46] via-[#0F766E] to-[#0D1322]",
                icon: "M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z",
              },
              {
                key: "carnet",
                title: t("Carnet Oficial", "Official ID Card"),
                subtitle: t("Carnet vertical oficial con QR", "Vertical official ID card with QR"),
                badge: 0,
                gradient: "from-[#4A1C5C] via-[#7E3D97] to-[#0D1322]",
                icon: "M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z",
              },
              {
                key: "pagos",
                title: t("Método de Pago", "Payment Method"),
                subtitle: t("Mensualidad, material o actividad", "Monthly fee, material or activity"),
                badge: unreadNotifs.length,
                gradient: "from-[#064E3B] via-[#047857] to-[#0D1322]",
                icon: "M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z",
              },
              {
                key: "solicitudes",
                title: t("Solicitudes de Materiales", "Material Requests"),
                subtitle: t("Uniformes, costo y entrega", "Uniforms, cost & delivery"),
                badge: myRequests.filter((r) => r.status === "pendiente" || r.coachResponse).length,
                gradient: "from-[#381B4C] via-[#6D28D9] to-[#0D1322]",
                icon: "M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z",
              },
              {
                key: "agenda",
                title: t("Agenda de Eventos", "Events Agenda"),
                subtitle: t("Calendario y flyers del club", "Club calendar & flyers"),
                badge: unreadEventNotices.length,
                gradient: "from-[#0F172A] via-[#0E7490] to-[#0D1322]",
                icon: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5",
              },
              {
                key: "asistencia",
                title: t("Reporte de Asistencia", "Attendance Report"),
                subtitle: t("Gráfico personal de asistencias", "Personal attendance chart"),
                badge: state.attendanceRecords.filter((r) => r.athleteId === athlete.athleteId).length,
                gradient: "from-[#1E1B4B] via-[#0F766E] to-[#0D1322]",
                icon: "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z",
              },
            ] as const
          ).map((mod) => (
            <button
              key={mod.key}
              type="button"
              onClick={() => {
                setActiveTab(mod.key);
                if (mod.key === "pagos") {
                  setShowPaymentMethodsModal(true);
                }
              }}
              className={`group relative overflow-hidden flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:p-5 text-left transition-all duration-200 hover:scale-[1.015] cursor-pointer bg-gradient-to-br ${mod.gradient} ${
                activeTab === mod.key
                  ? "border-[#4CE4D4] ring-2 ring-[#00B7A4]/40 shadow-xl"
                  : "border-white/15 hover:border-white/35 shadow-lg"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white backdrop-blur-sm">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d={mod.icon} />
                  </svg>
                </span>
                {mod.badge > 0 && (
                  <span className="rounded-full bg-black/40 border border-white/20 px-2.5 py-0.5 text-xs font-extrabold text-amber-300">
                    {mod.badge}
                  </span>
                )}
              </div>
              <div>
                <p className="text-sm sm:text-base font-extrabold text-white">{mod.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-200/80">{mod.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {athlete.profileCompleted && activeTab === "carnet" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#4CE4D4]/30 bg-[#0D1322] p-5">
            <div>
              <h2 className="text-base font-extrabold text-white">
                {t("Carnet Oficial y Constancia de Pertenencia", "Official ID Card & Membership Certificate")}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t(
                  "Descarga tu constancia formal que acredita tu pertenencia a la academia SYNERGIA ALL STARS, firmada por la Dirección General.",
                  "Download your formal membership certificate for SYNERGIA ALL STARS, signed by the School Director."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => generateAthleteConstanciaPdf(athlete)}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#00B7A4] px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#4CE4D4] transition cursor-pointer"
            >
              📄 {t("Descargar Constancia (PDF)", "Download Certificate (PDF)")}
            </button>
          </div>

          <AthleteCarnet athlete={athlete} />
        </div>
      )}

      {athlete.profileCompleted && activeTab === "agenda" && (
        <section className="space-y-6 rounded-3xl border border-white/10 bg-[#0D1322] p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-5">
            <div>
              <span className="inline-block rounded-full bg-[#00B7A4]/15 border border-[#00B7A4]/35 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#4CE4D4]">
                SYNERGIA ALL STARS
              </span>
              <h2 className="mt-2 text-xl sm:text-2xl font-black tracking-tight text-white">
                {t("Agenda Oficial de Eventos", "Official Events Agenda")}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t(
                  "Competencias, evaluaciones, galas y actividades programadas por la academia.",
                  "Competitions, evaluations, galas and activities scheduled by the academy."
                )}
              </p>
            </div>
            <div className="self-start rounded-2xl border border-white/10 bg-[#070B14] px-4 py-2.5 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t("Programados", "Scheduled")}
              </p>
              <p className="text-xl font-black text-[#4CE4D4]">{state.events.length}</p>
            </div>
          </div>

          {state.events.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">
              {t("No hay eventos programados por el momento.", "No events scheduled at this time.")}
            </p>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {state.events.map((ev) => {
                const [, mStr = "01", dStr = "01"] = ev.date.split("-");
                const monthNames = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
                const monthLabel = monthNames[Math.max(0, (Number(mStr) || 1) - 1)] ?? "MES";
                return (
                  <article
                    key={ev.id}
                    className="group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0F172A] via-[#0B1120] to-[#1A102B] p-5 transition-all hover:border-[#00B7A4]/50 shadow-lg"
                  >
                    <div className="flex items-start gap-4">
                      {/* Tarjeta de Fecha */}
                      <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-[#00B7A4]/40 bg-[#00B7A4]/15 text-center">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#4CE4D4]">
                          {monthLabel}
                        </span>
                        <span className="text-xl font-black leading-none text-white mt-0.5">
                          {dStr}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-[#7E3D97]/35 border border-[#9D5BB8]/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-100">
                            {ev.category}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-amber-300">
                            {ev.time}
                          </span>
                        </div>

                        <h3 className="text-base font-extrabold text-white group-hover:text-[#4CE4D4] transition-colors">
                          {ev.title}
                        </h3>

                        {ev.location && (
                          <p className="text-xs font-semibold text-emerald-300">
                            📍 {ev.location}
                          </p>
                        )}
                        {ev.description && (
                          <p className="text-xs leading-relaxed text-slate-300">
                            {ev.description}
                          </p>
                        )}

                        {ev.flyerDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setAthleteFlyerModal({
                                title: ev.title,
                                url: ev.flyerDataUrl!,
                              })
                            }
                            className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#7E3D97] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#914BAE] transition-colors cursor-pointer"
                          >
                            🖼️ {t("Ver Flyer del Evento", "View Event Flyer")}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {athlete.profileCompleted && activeTab === "asistencia" && (() => {
        const myIds = new Set(
          [athlete.athleteId, athlete.documentId, athlete.applicationId]
            .filter(Boolean)
            .map((v) => v.trim().toUpperCase())
        );
        const myAttendance = state.attendanceRecords.filter((r) =>
          myIds.has((r.athleteId || "").trim().toUpperCase())
        );
        const qrCount = myAttendance.filter((r) => r.method === "qr").length;
        const manualCount = myAttendance.filter((r) => r.method === "manual").length;
        const thisMonthCount = myAttendance.filter((r) =>
          r.dateKey.startsWith(currentMonth)
        ).length;

        // Agrupar asistencias por mes (últimos 6 meses registrados o mes actual)
        const monthCounts = new Map<string, number>();
        monthCounts.set(currentMonth, thisMonthCount);
        myAttendance.forEach((r) => {
          const mk = r.dateKey.slice(0, 7);
          monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1);
        });
        // Correct double counting for currentMonth
        monthCounts.set(currentMonth, thisMonthCount);
        const chartEntries = Array.from(monthCounts.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-6);
        const maxVal = Math.max(1, ...chartEntries.map(([, v]) => v));

        return (
          <section className="space-y-6 rounded-3xl border border-white/10 bg-[#0D1322] p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {t("Mi Reporte Gráfico de Asistencia", "My Graphical Attendance Report")}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {t(
                    `Historial exclusivo de prácticas validadas para ${athlete.fullName} (${athlete.athleteId}).`,
                    `Exclusive record of validated practices for ${athlete.fullName} (${athlete.athleteId}).`
                  )}
                </p>
              </div>
              <span className="self-start rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-extrabold text-emerald-300">
                {athlete.athleteId}
              </span>
            </div>

            {/* Tarjetas resumen */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="text-[11px] font-semibold text-emerald-300">
                  {t("Total Asistencias", "Total Attendance")}
                </p>
                <p className="mt-1 text-2xl font-black text-white">{myAttendance.length}</p>
              </div>
              <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                <p className="text-[11px] font-semibold text-cyan-300">
                  {t("Mes Actual", "Current Month")}
                </p>
                <p className="mt-1 text-2xl font-black text-cyan-200">{thisMonthCount}</p>
              </div>
              <div className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-4">
                <p className="text-[11px] font-semibold text-purple-200">
                  {t("Escaneo QR", "QR Scan")}
                </p>
                <p className="mt-1 text-2xl font-black text-purple-200">{qrCount}</p>
              </div>
              <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
                <p className="text-[11px] font-semibold text-amber-300">
                  {t("Registro Manual", "Manual Entry")}
                </p>
                <p className="mt-1 text-2xl font-black text-amber-200">{manualCount}</p>
              </div>
            </div>

            {/* Gráfico de barras mensual */}
            <div className="rounded-2xl border border-white/10 bg-[#070B14]/80 p-5 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {t("Asistencias por Mes", "Monthly Attendance Chart")}
              </p>
              <div className="flex items-end justify-around gap-3 h-44 pt-4 border-b border-white/10 pb-2">
                {chartEntries.map(([mk, count]) => {
                  const pct = Math.max(8, Math.round((count / maxVal) * 100));
                  return (
                    <div key={mk} className="flex flex-1 max-w-[76px] flex-col items-center gap-2 h-full justify-end">
                      <span className="font-mono text-xs font-extrabold text-[#4CE4D4]">
                        {count}
                      </span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full rounded-t-xl bg-gradient-to-t from-[#7E3D97] to-[#00B7A4] shadow-lg shadow-[#00B7A4]/20 transition-all"
                      />
                      <span className="font-mono text-[10px] font-semibold text-slate-400">
                        {mk}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Listado cronológico exclusivo del atleta */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {t("Detalle de Prácticas Registradas", "Recorded Practice History")}
              </p>
              {myAttendance.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-[#070B14]/60 py-8 text-center text-xs text-slate-400">
                  {t(
                    "Aún no tienes asistencias registradas.",
                    "You do not have any recorded attendance yet."
                  )}
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {myAttendance.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14]/80 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-white">{rec.dateKey}</p>
                        <p className="text-[11px] text-slate-400">{rec.category}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                          {rec.method === "qr" ? "QR" : "Manual"}
                        </span>
                        <span className="font-mono text-[11px] text-slate-300">
                          {new Date(rec.timestamp).toLocaleTimeString("es-VE", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {(!athlete.profileCompleted || activeTab === "perfil") && (
        <>

      {/* Formulario oficial de formalización del atleta */}
      <form
        onSubmit={handleSaveProfile}
        noValidate
        className="rounded-3xl border border-white/10 bg-[#0D1322] p-5 sm:p-8 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Formulario Oficial de Formalización · Perfil del Atleta
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Completa todos los campos obligatorios y adjunta tu foto tipo carnet en fondo blanco para generar tu carnet y perfil membretado en PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={() => generateAthleteProfilePdf(athlete)}
            className="shrink-0 rounded-xl border border-[#4CE4D4]/40 bg-[#00B7A4]/15 px-4 py-2 text-xs font-bold text-[#4CE4D4] hover:bg-[#00B7A4]/25 cursor-pointer"
          >
            Perfil del Atleta
          </button>
        </div>

        {/* Datos precargados de inscripción */}
        <div className="grid gap-4 sm:grid-cols-3 rounded-2xl border border-white/10 bg-[#070B14]/70 p-4 text-xs">
          <div>
            <span className="text-slate-400 block">ID Oficial del Atleta:</span>
            <span className="font-mono font-bold text-amber-300">
              {athlete.athleteId}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Grupo Asignado:</span>
            <span className="font-semibold text-emerald-300">
              {athlete.category}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Posición:</span>
            <span className="font-semibold text-white">
              {athlete.position}
            </span>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div id="field-fullName" className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-200">
              Nombre Completo y Apellido del Deportista *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError("fullName");
              }}
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.fullName
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.fullName && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta completar este campo obligatorio.
              </p>
            )}
          </div>

          <div id="field-birthDate">
            <label className="block text-sm font-semibold text-slate-200">
              Fecha de Nacimiento *
            </label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => {
                handleBirthDateChange(e.target.value);
                clearFieldError("birthDate");
                clearFieldError("age");
              }}
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white [color-scheme:dark] focus:outline-none ${
                fieldErrors.birthDate
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.birthDate && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar la fecha de nacimiento.
              </p>
            )}
          </div>

          <div id="field-age">
            <label className="block text-sm font-semibold text-slate-200">
              Edad *
            </label>
            <input
              type="number"
              min={1}
              value={age}
              onChange={(e) => {
                setAge(e.target.value);
                clearFieldError("age");
              }}
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.age
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.age && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar una edad válida.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-200">
              Cédula de Identidad del Deportista
            </label>
            <input
              type="text"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              placeholder="V-00000000"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-200">
              Tipo de Sangre *
            </label>
            <select
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
            >
              {BLOOD_TYPES.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
          </div>

          {/* Condición médica o lesión previa */}
          <div className="sm:col-span-2 rounded-2xl border border-white/10 bg-[#070B14]/60 p-4 space-y-3">
            <p className="text-sm font-semibold text-slate-200">
              ¿El deportista padece alguna enfermedad, condición médica o lesión previa que el club deba tener en cuenta previamente? *
            </p>
            <div className="flex gap-6 text-sm text-white">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="medicalCondition"
                  checked={hasMedicalCondition}
                  onChange={() => setHasMedicalCondition(true)}
                  className="accent-emerald-400"
                />
                Sí
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="medicalCondition"
                  checked={!hasMedicalCondition}
                  onChange={() => setHasMedicalCondition(false)}
                  className="accent-emerald-400"
                />
                No
              </label>
            </div>
            {hasMedicalCondition && (
              <div id="field-medicalConditionDetail">
                <label className="block text-xs font-semibold text-amber-300">
                  Si la respuesta anterior fue SÍ, por favor especifique el diagnóstico, si requiere medicación y las recomendaciones que debe conocer el club *
                </label>
                <textarea
                  rows={2}
                  value={medicalConditionDetail}
                  onChange={(e) => {
                    setMedicalConditionDetail(e.target.value);
                    clearFieldError("medicalConditionDetail");
                  }}
                  className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-2.5 text-sm text-white focus:outline-none ${
                    fieldErrors.medicalConditionDetail
                      ? "border-rose-500 ring-2 ring-rose-500/30"
                      : "border-white/15 focus:border-emerald-400"
                  }`}
                />
                {fieldErrors.medicalConditionDetail && (
                  <p className="mt-1 text-xs font-bold text-rose-400">
                    ⚠ Falta especificar el diagnóstico o detalle médico.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Alergia a medicamentos */}
          <div className="sm:col-span-2 rounded-2xl border border-white/10 bg-[#070B14]/60 p-4 space-y-3">
            <p className="text-sm font-semibold text-slate-200">
              ¿El deportista es alérgico/a a algún medicamento? *
            </p>
            <div className="flex gap-6 text-sm text-white">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="medAllergy"
                  checked={hasAllergies}
                  onChange={() => setHasAllergies(true)}
                  className="accent-emerald-400"
                />
                Sí
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="medAllergy"
                  checked={!hasAllergies}
                  onChange={() => setHasAllergies(false)}
                  className="accent-emerald-400"
                />
                No
              </label>
            </div>
            {hasAllergies && (
              <div id="field-allergiesDetail">
                <label className="block text-xs font-semibold text-amber-300">
                  Si la respuesta anterior fue SÍ, por favor especifique a cuáles medicamentos *
                </label>
                <input
                  type="text"
                  value={allergiesDetail}
                  onChange={(e) => {
                    setAllergiesDetail(e.target.value);
                    clearFieldError("allergiesDetail");
                  }}
                  className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-2.5 text-sm text-white focus:outline-none ${
                    fieldErrors.allergiesDetail
                      ? "border-rose-500 ring-2 ring-rose-500/30"
                      : "border-white/15 focus:border-emerald-400"
                  }`}
                />
                {fieldErrors.allergiesDetail && (
                  <p className="mt-1 text-xs font-bold text-rose-400">
                    ⚠ Falta especificar a cuáles medicamentos es alérgico.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Datos del Representante */}
          <div id="field-repName" className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-200">
              Nombre y apellido del Representante (si el deportista es menor de edad) o sus datos personales si es mayor de edad *
            </label>
            <input
              type="text"
              value={repName}
              onChange={(e) => {
                setRepName(e.target.value);
                clearFieldError("repName");
              }}
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.repName
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.repName && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta completar el nombre del representante o personal.
              </p>
            )}
          </div>

          <div id="field-repDocumentId">
            <label className="block text-sm font-semibold text-slate-200">
              Cédula de Identidad del Representante (o personal si es mayor de edad) *
            </label>
            <input
              type="text"
              value={repDocumentId}
              onChange={(e) => {
                setRepDocumentId(e.target.value);
                clearFieldError("repDocumentId");
              }}
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.repDocumentId
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.repDocumentId && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar la cédula de identidad.
              </p>
            )}
          </div>

          <div id="field-clubJoinDate">
            <label className="block text-sm font-semibold text-slate-200">
              Fecha de Ingreso al Club *
            </label>
            <input
              type="date"
              value={clubJoinDate}
              onChange={(e) => {
                setClubJoinDate(e.target.value);
                clearFieldError("clubJoinDate");
              }}
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white [color-scheme:dark] focus:outline-none ${
                fieldErrors.clubJoinDate
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.clubJoinDate && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar la fecha de ingreso al club.
              </p>
            )}
          </div>

          <div id="field-repPhone">
            <label className="block text-sm font-semibold text-slate-200">
              Número de Contacto Principal del Representante (o personal) *
            </label>
            <input
              type="tel"
              value={repPhone}
              onChange={(e) => {
                setRepPhone(e.target.value);
                clearFieldError("repPhone");
              }}
              placeholder="+58 414 000 0000"
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.repPhone
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.repPhone && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar el número de contacto principal.
              </p>
            )}
          </div>

          <div id="field-repSecondaryPhone">
            <label className="block text-sm font-semibold text-slate-200">
              Número de Contacto Secundario del Representante (o personal) *
            </label>
            <input
              type="tel"
              value={repSecondaryPhone}
              onChange={(e) => {
                setRepSecondaryPhone(e.target.value);
                clearFieldError("repSecondaryPhone");
              }}
              placeholder="+58 424 000 0000"
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.repSecondaryPhone
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.repSecondaryPhone && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar el número de contacto secundario.
              </p>
            )}
          </div>

          <div id="field-homeAddress" className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-200">
              Dirección de vivienda del atleta *
            </label>
            <input
              type="text"
              value={homeAddress}
              onChange={(e) => {
                setHomeAddress(e.target.value);
                clearFieldError("homeAddress");
              }}
              placeholder="Urbanización / Calle / Edificio o Casa / Ciudad"
              className={`mt-1.5 w-full rounded-xl border bg-[#070B14] px-4 py-3 text-sm text-white focus:outline-none ${
                fieldErrors.homeAddress
                  ? "border-rose-500 ring-2 ring-rose-500/30"
                  : "border-white/15 focus:border-emerald-400"
              }`}
            />
            {fieldErrors.homeAddress && (
              <p className="mt-1 text-xs font-bold text-rose-400">
                ⚠ Falta indicar la dirección de vivienda.
              </p>
            )}
          </div>

          {/* Documentos requeridos (máx 10 MB) */}
          <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3 rounded-2xl border border-white/10 bg-[#070B14]/60 p-4">
            <div
              id="field-athleteIdDocDataUrl"
              className={`rounded-xl p-2 transition-colors ${
                fieldErrors.athleteIdDocDataUrl
                  ? "border border-rose-500 bg-rose-500/10"
                  : ""
              }`}
            >
              <label className="block text-xs font-bold text-slate-200">
                Foto partida de nacimiento o cédula del deportista *
              </label>
              <p className="text-[10px] text-slate-400 mt-0.5">
                PDF, documento o imagen. Máx: 10 MB.
              </p>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={(e) => handleDocUpload(e, "athleteDoc")}
                className="mt-2 w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-white/15 file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-white"
              />
              {athleteIdDocName && (
                <p className="mt-1 text-[10px] text-emerald-300 truncate">
                  ✓ {athleteIdDocName}
                </p>
              )}
              {fieldErrors.athleteIdDocDataUrl && (
                <p className="mt-1 text-[11px] font-bold text-rose-400">
                  ⚠ Falta adjuntar este documento.
                </p>
              )}
            </div>

            <div
              id="field-photoDataUrl"
              className={`rounded-xl p-2 transition-colors ${
                fieldErrors.photoDataUrl
                  ? "border border-rose-500 bg-rose-500/10"
                  : ""
              }`}
            >
              <label className="block text-xs font-bold text-amber-300">
                Foto tipo carnet del deportista (fondo blanco) *
              </label>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Imagen para carnet y perfil PDF. Máx: 10 MB.
              </p>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="mt-2 w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-500 file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-slate-950"
              />
              {photoDataUrl && (
                <p className="mt-1 text-[10px] text-emerald-300">
                  ✓ Foto carnet cargada
                </p>
              )}
              {fieldErrors.photoDataUrl && (
                <p className="mt-1 text-[11px] font-bold text-rose-400">
                  ⚠ Falta adjuntar la foto tipo carnet.
                </p>
              )}
            </div>

            <div
              id="field-repIdDocDataUrl"
              className={`rounded-xl p-2 transition-colors ${
                fieldErrors.repIdDocDataUrl
                  ? "border border-rose-500 bg-rose-500/10"
                  : ""
              }`}
            >
              <label className="block text-xs font-bold text-slate-200">
                Foto cédula del representante (o personal) *
              </label>
              <p className="text-[10px] text-slate-400 mt-0.5">
                PDF, documento o imagen. Máx: 10 MB.
              </p>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={(e) => handleDocUpload(e, "repDoc")}
                className="mt-2 w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-white/15 file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-white"
              />
              {repIdDocName && (
                <p className="mt-1 text-[10px] text-emerald-300 truncate">
                  ✓ {repIdDocName}
                </p>
              )}
              {fieldErrors.repIdDocDataUrl && (
                <p className="mt-1 text-[11px] font-bold text-rose-400">
                  ⚠ Falta adjuntar la cédula del representante.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* TÉRMINOS Y CONDICIONES */}
        <div className="rounded-2xl border border-[#00B7A4]/30 bg-[#070B14]/80 p-5 space-y-3 text-xs text-slate-300 leading-relaxed">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#4CE4D4]">
            Términos y Condiciones
          </h3>
          <ol className="list-decimal pl-5 space-y-2">
            <li>
              Los deportistas del club, deben tener una actitud deportiva adecuada y respetuosa, con sus compañeros, entrenadores y demás personas del ámbito deportivo.
            </li>
            <li>
              Los pagos de la mensualidad se deben realizar los primeros 10 días de cada mes, dicha fecha podrá extenderse (según sea el caso) hasta el día 15 del mes, luego de esta fecha, el deportista no podrá ingresar a los entrenamientos hasta que el PAGO de la mensualidad sea saldado. Con el retraso de 3 mensualidades consecutivas, el deportista no podrá seguir participando en las actividades.
            </li>
            <li>
              Con el fin de garantizar la continuidad de las actividades deportivas, se establece que la mensualidad deberá ser cancelada en su totalidad durante los doce meses del año, incluyendo los meses de agosto y diciembre. Estos pagos contribuyen a cubrir los costos operativos del club durante todo el año.
            </li>
          </ol>
          <label
            id="field-acceptedTerms"
            className={`flex items-center gap-2.5 pt-2 text-sm font-bold cursor-pointer rounded-xl p-2 ${
              fieldErrors.acceptedTerms
                ? "border border-rose-500 bg-rose-500/10 text-rose-300"
                : "text-white"
            }`}
          >
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                clearFieldError("acceptedTerms");
              }}
              className="h-4 w-4 accent-[#00B7A4]"
            />
            He leído y acepto los Términos y Condiciones *
          </label>
          {fieldErrors.acceptedTerms && (
            <p className="text-xs font-bold text-rose-400">
              ⚠ Debes marcar que aceptas los Términos y Condiciones.
            </p>
          )}
        </div>

        {/* RELEVO DE RESPONSABILIDAD */}
        <div className="rounded-2xl border border-[#9D5BB8]/35 bg-[#070B14]/80 p-5 space-y-3 text-xs text-slate-300 leading-relaxed">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-purple-200">
            Relevo de Responsabilidad
          </h3>
          <p>
            Yo, padre / representante de la deportista a continuación inscrita, entendiendo que la práctica deportiva es una actividad que puede ocasionar daños o lesiones, autorizo a que mi representado(a) participe en los entrenamientos del club deportivo de Porrismo Synergia All Stars. Y relevo al club, entrenadores y empleados, de toda responsabilidad o compromisos relacionados con daños y perjuicios que surjan o que tengan que ver con la participación de mi hijo(a) en este deporte (Porrismo/Cheerleading).
          </p>
          <p>
            Certifico que conozco los riesgos y responsabilidades, y que mi representado(a) está en la capacidad de practicar esta disciplina deportiva, y que la misma es voluntaria.
          </p>
          <label
            id="field-acceptedWaiver"
            className={`flex items-center gap-2.5 pt-2 text-sm font-bold cursor-pointer rounded-xl p-2 ${
              fieldErrors.acceptedWaiver
                ? "border border-rose-500 bg-rose-500/10 text-rose-300"
                : "text-white"
            }`}
          >
            <input
              type="checkbox"
              checked={acceptedWaiver}
              onChange={(e) => {
                setAcceptedWaiver(e.target.checked);
                clearFieldError("acceptedWaiver");
              }}
              className="h-4 w-4 accent-[#7E3D97]"
            />
            He leído y acepto el Relevo de Responsabilidad del Club *
          </label>
          {fieldErrors.acceptedWaiver && (
            <p className="text-xs font-bold text-rose-400">
              ⚠ Debes marcar que aceptas el Relevo de Responsabilidad.
            </p>
          )}
        </div>

        {(fileError || Object.keys(fieldErrors).length > 0) && (
          <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-4 text-xs text-rose-200 space-y-2">
            <p className="font-extrabold text-rose-300">
              ⚠ {fileError || "Faltan campos obligatorios por completar:"}
            </p>
            {Object.keys(fieldErrors).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(fieldErrors).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      document
                        .getElementById(`field-${key}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "center" })
                    }
                    className="rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-100 hover:bg-rose-500/35 cursor-pointer"
                  >
                    Ir a: {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {savedSuccess && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            ¡Inscripción formalizada y perfil guardado! Ya puedes descargar tu Perfil en Hoja Membretada PDF o imprimir tu Carnet abajo.
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            Guardar Perfil y Generar Carnet
          </button>
          <button
            type="button"
            onClick={() => generateAthleteProfilePdf(athlete)}
            className="rounded-xl border border-[#4CE4D4]/40 bg-[#00B7A4]/15 px-6 py-3 text-sm font-bold text-[#4CE4D4] hover:bg-[#00B7A4]/25 cursor-pointer"
          >
            Perfil del Atleta
          </button>
        </div>
      </form>

      {athlete.profileCompleted && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-rose-200">
              {t("Retiro / Baja de la Escuela", "Withdraw from Academy")}
            </h3>
            <p className="text-xs text-slate-300">
              {t(
                "Si no deseas asistir más a la escuela, puedes solicitar la baja definitiva. Se enviará una notificación al Administrador.",
                "If you no longer wish to attend the academy, you can request permanent withdrawal. A notification will be sent to the Administrator."
              )}
            </p>
            {(dropSentMsg ||
              (state.dropRequests ?? []).some(
                (d) =>
                  d.athleteId === athlete.athleteId && d.status === "pendiente"
              )) && (
              <p className="text-xs font-semibold text-amber-300 pt-1">
                {dropSentMsg ??
                  t(
                    "Solicitud de baja enviada (pendiente de eliminación definitiva por el Administrador).",
                    "Drop request sent (pending permanent deletion by Administrator)."
                  )}
              </p>
            )}
          </div>
          {!(state.dropRequests ?? []).some(
            (d) => d.athleteId === athlete.athleteId && d.status === "pendiente"
          ) && (
            <button
              type="button"
              onClick={() => {
                setDropPassword("");
                setDropReason("");
                setDropError(null);
                setDropModalOpen(true);
              }}
              className="shrink-0 rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
            >
              {t("Dar de Baja al Atleta", "Request Athlete Drop")}
            </button>
          )}
        </div>
      )}

      {dropModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setDropModalOpen(false)}
        >
          <form
            onSubmit={handleRequestAthleteDrop}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0D1322] p-6 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-lg font-extrabold text-white">
                {t("Confirmar Solicitud de Baja", "Confirm Drop Request")}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {t(
                  "Ingresa tu clave de usuario para notificar al Administrador y solicitar la eliminación definitiva de tu cuenta.",
                  "Enter your user password to notify the Administrator and request permanent account deletion."
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                {t("Motivo de retiro (opcional)", "Reason for leaving (optional)")}
              </label>
              <input
                type="text"
                value={dropReason}
                onChange={(e) => setDropReason(e.target.value)}
                placeholder={t("Ej. Cambio de residencia / horarios", "e.g. Moving / schedule")}
                className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                {t("Clave del usuario *", "User password *")}
              </label>
              <input
                type="password"
                required
                value={dropPassword}
                onChange={(e) => setDropPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
              />
            </div>

            {dropError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 p-3 text-xs text-rose-200">
                {dropError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDropModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                {t("Cancelar", "Cancel")}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
              >
                {t("Enviar Solicitud de Baja", "Send Drop Request")}
              </button>
            </div>
          </form>
        </div>
      )}
        </>
      )}

      {athlete.profileCompleted && activeTab === "pagos" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSubmitPayment}
            className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {t("Registrar Pago", "Register Payment")}
                </h2>
                <p className="mt-1 text-xs text-amber-300">
                  {t(
                    "Selecciona el concepto (mensualidad, solicitud de material o actividad/torneo) y adjunta tu comprobante.",
                    "Select the payment concept (monthly fee, material request, or tournament/activity) and submit proof."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentMethodsModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#4CE4D4]/50 bg-[#00B7A4]/20 px-3.5 py-2 text-xs font-extrabold text-[#4CE4D4] transition hover:bg-[#00B7A4]/30 cursor-pointer"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                </svg>
                {t("Métodos de Pago", "Payment Methods")}
              </button>
            </div>

            {/* Concepto del Pago */}
            <div className="space-y-3 rounded-2xl border border-white/10 bg-[#070B14]/70 p-3.5">
              <label className="block text-xs font-semibold text-slate-200">
                {t("Concepto del Pago *", "Payment Concept *")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: "mensualidad", label: t("Mensualidad", "Monthly Fee") },
                    {
                      key: "inscripcion",
                      label: t("Inscripción", "Enrollment"),
                    },
                    { key: "solicitud_material", label: t("Solicitud Material", "Material Request") },
                    { key: "actividad_especial", label: t("Torneo / Actividad", "Tournament / Activity") },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => {
                      setPaymentConcept(c.key);
                      if (c.key === "mensualidad") {
                        setPayAmount(String(athleteMonthlyFee));
                      } else if (c.key === "inscripcion") {
                        setPayAmount(String(athleteEnrollmentFee));
                      } else if (c.key === "solicitud_material") {
                        const firstReq = myRequests.find((r) => r.estimatedCost !== undefined) ?? myRequests[0];
                        if (firstReq) {
                          setSelectedRequestId(firstReq.id);
                          if (firstReq.estimatedCost !== undefined) {
                            setPayAmount(String(firstReq.estimatedCost));
                          }
                        }
                      } else if (c.key === "actividad_especial") {
                        const firstChg = (state.specialCharges ?? [])[0];
                        if (firstChg) {
                          setSelectedChargeId(firstChg.id);
                          setPayAmount(String(firstChg.amount));
                        }
                      }
                    }}
                    className={`rounded-xl border py-2 px-2.5 text-xs font-bold transition-all cursor-pointer ${
                      paymentConcept === c.key
                        ? "border-purple-400 bg-[#7E3D97]/35 text-purple-100"
                        : "border-white/15 bg-[#0D1322] text-slate-300 hover:text-white"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {paymentConcept === "solicitud_material" && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {t("Selecciona tu solicitud de material *", "Select your material request *")}
                  </label>
                  {myRequests.length === 0 ? (
                    <p className="text-[11px] text-amber-300">
                      {t("No tienes solicitudes de materiales creadas.", "You have no material requests yet.")}
                    </p>
                  ) : (
                    <select
                      required
                      value={selectedRequestId}
                      onChange={(e) => {
                        setSelectedRequestId(e.target.value);
                        const found = myRequests.find((r) => r.id === e.target.value);
                        if (found?.estimatedCost !== undefined) {
                          setPayAmount(String(found.estimatedCost));
                        }
                      }}
                      className="w-full rounded-xl border border-white/15 bg-[#0D1322] px-3 py-2 text-xs text-white"
                    >
                      <option value="">{t("-- Elige una solicitud --", "-- Choose request --")}</option>
                      {myRequests.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.itemType} (x{r.quantity}) · {r.detail}
                          {r.estimatedCost !== undefined ? ` — $${r.estimatedCost.toFixed(2)}` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {paymentConcept === "actividad_especial" && (() => {
                const visibleSpecialCharges = (state.specialCharges ?? []).filter(
                  (c) =>
                    !c.targetGroups ||
                    c.targetGroups.length === 0 ||
                    c.targetGroups.includes("GENERAL") ||
                    c.targetGroups.includes(athlete.category)
                );
                return (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {t("Selecciona el torneo o actividad *", "Select tournament or activity *")}
                  </label>
                  {visibleSpecialCharges.length === 0 ? (
                    <p className="text-[11px] text-amber-300">
                      {t(
                        "No hay cobros de torneos o actividades publicados para tu grupo.",
                        "No tournament or activity fees published for your group."
                      )}
                    </p>
                  ) : (
                    <select
                      required
                      value={selectedChargeId}
                      onChange={(e) => {
                        setSelectedChargeId(e.target.value);
                        const found = visibleSpecialCharges.find(
                          (c) => c.id === e.target.value
                        );
                        if (found) setPayAmount(String(found.amount));
                      }}
                      className="w-full rounded-xl border border-white/15 bg-[#0D1322] px-3 py-2 text-xs text-white"
                    >
                      <option value="">{t("-- Elige una actividad --", "-- Choose activity --")}</option>
                      {visibleSpecialCharges.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} — ${c.amount.toFixed(2)}
                          {c.allowInstallments ? ` (Hasta ${c.maxInstallments} pagos)` : ""}
                          {c.dueDate ? ` (Límite: ${c.dueDate})` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                );
              })()}

              {/* Modalidad de Pago: Completo vs Fraccionado / Abono */}
              {(() => {
                const payStatus = getAthletePaymentStatus(state, athlete);
                const selectedCharge = (state.specialCharges ?? []).find(
                  (c) => c.id === selectedChargeId
                );
                const canFractionMonthly =
                  paymentConcept === "mensualidad" && (state.allowMonthlyAbono ?? true);
                const canFractionEvent =
                  paymentConcept === "actividad_especial" &&
                  Boolean(selectedCharge?.allowInstallments);

                if (!canFractionMonthly && !canFractionEvent) return null;

                const maxInst =
                  canFractionEvent && selectedCharge?.maxInstallments
                    ? selectedCharge.maxInstallments
                    : 2;

                return (
                  <div className="space-y-2.5 border-t border-white/10 pt-3">
                    {canFractionMonthly && (
                      <div className="rounded-xl border border-white/10 bg-[#0D1322] p-2.5 text-[11px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-slate-300">
                            {t("Estado mensualidad actual:", "Current month status:")}
                          </span>
                          <span
                            className={`font-extrabold ${
                              payStatus.paidCurrentMonth
                                ? "text-emerald-300"
                                : payStatus.hasPartialAbono
                                ? "text-amber-300"
                                : "text-rose-300"
                            }`}
                          >
                            {payStatus.paidCurrentMonth
                              ? t("Aprobado Completo", "Fully Approved")
                              : payStatus.hasPartialAbono
                              ? t(
                                  `Abonado $${payStatus.paidAmountCurrentMonth.toFixed(2)} / $${athleteMonthlyFee.toFixed(2)} (Resta $${payStatus.remainingCurrentMonth.toFixed(2)}) · Asistencia Habilitada`,
                                  `Paid $${payStatus.paidAmountCurrentMonth.toFixed(2)} / $${athleteMonthlyFee.toFixed(2)} ($${payStatus.remainingCurrentMonth.toFixed(2)} left) · Attendance Enabled`
                                )
                              : t("Sin abonos aprobados este mes", "No approved installments this month")}
                          </span>
                        </div>
                      </div>
                    )}

                    <label className="block text-[11px] font-semibold text-slate-200">
                      {t("Modalidad de Pago *", "Payment Plan *")}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayPlan("completo");
                          setSelectedInstallmentNumber(1);
                          if (canFractionMonthly) {
                            const fullOrRemaining = payStatus.hasPartialAbono
                              ? payStatus.remainingCurrentMonth
                              : athleteMonthlyFee;
                            setPayAmount(String(fullOrRemaining));
                          } else if (selectedCharge) {
                            setPayAmount(String(selectedCharge.amount));
                          }
                        }}
                        className={`rounded-xl border py-2 px-3 text-xs font-bold transition cursor-pointer ${
                          payPlan === "completo"
                            ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                            : "border-white/15 bg-[#0D1322] text-slate-300 hover:text-white"
                        }`}
                      >
                        {t("Pago Completo", "Full Payment")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPayPlan("abono");
                          setSelectedInstallmentNumber(1);
                          if (canFractionMonthly) {
                            const half = Math.max(
                              1,
                              Math.round((athleteMonthlyFee / 2) * 100) / 100
                            );
                            setPayAmount(String(half));
                          } else if (selectedCharge) {
                            const cuota =
                              Math.round((selectedCharge.amount / maxInst) * 100) / 100;
                            setPayAmount(String(cuota));
                          }
                        }}
                        className={`rounded-xl border py-2 px-3 text-xs font-bold transition cursor-pointer ${
                          payPlan === "abono"
                            ? "border-amber-400 bg-amber-500/20 text-amber-200"
                            : "border-white/15 bg-[#0D1322] text-slate-300 hover:text-white"
                        }`}
                      >
                        {canFractionEvent
                          ? t(`Fraccionado (hasta ${maxInst} pagos)`, `Installments (up to ${maxInst})`)
                          : t("Abono / Fraccionado", "Partial / Installment")}
                      </button>
                    </div>

                    {payPlan === "abono" && canFractionEvent && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-slate-300">
                          {t("Número de pago:", "Installment #:")}
                        </span>
                        {Array.from({ length: maxInst }, (_, i) => i + 1).map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setSelectedInstallmentNumber(num)}
                            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                              selectedInstallmentNumber === num
                                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                                : "border-white/15 bg-[#0D1322] text-slate-300"
                            }`}
                          >
                            {t(`Pago ${num}/${maxInst}`, `Part ${num}/${maxInst}`)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Método de Pago *", "Payment Method *")}
                </label>
                <button
                  type="button"
                  onClick={() => setShowPaymentMethodsModal(true)}
                  className="text-[11px] font-bold text-[#4CE4D4] underline hover:text-white cursor-pointer"
                >
                  {t("Ver datos / cámara / solicitar Zelle", "View details / camera / request Zelle")}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: "pago_movil", label: "Pago Móvil" },
                    { key: "efectivo", label: t("Efectivo $", "Cash $") },
                    { key: "zelle", label: "Zelle $" },
                    { key: "binance", label: "Binance" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setPayMethod(m.key);
                      if (m.key === "zelle") {
                        setPayBank("Zelle");
                        setModalPaymentTab("zelle");
                        setShowPaymentMethodsModal(true);
                      } else if (m.key === "binance") {
                        setPayBank("Binance");
                        setModalPaymentTab("binance");
                        setShowPaymentMethodsModal(true);
                      } else if (m.key === "pago_movil") {
                        setModalPaymentTab("pago_movil");
                        setShowPaymentMethodsModal(true);
                      } else if (m.key === "efectivo") {
                        setModalPaymentTab("efectivo");
                        setShowPaymentMethodsModal(true);
                      }
                    }}
                    className={`rounded-xl border py-2.5 px-2 text-xs font-bold transition-all cursor-pointer ${
                      payMethod === m.key
                        ? "border-[#00B7A4] bg-[#00B7A4]/20 text-[#4CE4D4]"
                        : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Mes correspondiente *", "Billing Month *")}
                </label>
                <input
                  type="month"
                  required
                  value={payMonth}
                  onChange={(e) => setPayMonth(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Monto ($) *", "Amount ($) *")}
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            {payMethod !== "efectivo" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-200">
                    {t("Banco *", "Bank *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={payBank}
                    onChange={(e) => setPayBank(e.target.value)}
                    placeholder="Ej. Banesco / Mercantil / BDV"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200">
                    {t("Número de Referencia *", "Reference Number *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="Ej. 00458912"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200">
                    {t("Número de Cédula *", "ID Number *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={payDocId}
                    onChange={(e) => setPayDocId(e.target.value)}
                    placeholder="V-00000000"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                {payMethod === "pago_movil" && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200">
                        {t("Número de Teléfono *", "Phone Number *")}
                      </label>
                      <input
                        type="tel"
                        required
                        value={payPhone}
                        onChange={(e) => setPayPhone(e.target.value)}
                        placeholder="0414-0000000"
                        className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                      <strong className="font-bold">
                        {t("Nota de tasa BCV:", "BCV Rate Notice:")}
                      </strong>{" "}
                      {t(
                        "El monto a transferir por Pago Móvil debe ser calculado a la tasa Euro del Banco Central de Venezuela (BCV) vigente.",
                        "The Pago Móvil transfer amount must be calculated at the current Central Bank of Venezuela (BCV) Euro rate."
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {payMethod === "efectivo" && (
              <div className="space-y-2 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
                <label className="block text-xs font-bold text-amber-300">
                  {t(
                    "Foto del Efectivo (Obligatoria antes de entregar) *",
                    "Photo of Cash (Required before handing over) *"
                  )}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  required={!payCashPhoto}
                  onChange={handleCashPhotoUpload}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-amber-400/20 file:px-3 file:py-2 file:text-xs file:font-bold file:text-amber-300"
                />
                {payCashPhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={payCashPhoto}
                    alt="Comprobante efectivo"
                    className="mt-2 h-36 w-auto rounded-xl border border-white/15 object-cover"
                  />
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Observaciones (opcional)", "Notes (optional)")}
              </label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder={t("Detalle adicional del pago", "Additional payment detail")}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            {paySuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {paySuccess}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              {t("Enviar Pago para Verificación", "Submit Payment for Verification")}
            </button>
          </form>

          {/* Historial de pagos del atleta */}
          <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">
              {t("Mis Pagos Registrados", "My Registered Payments")} ({myPayments.length})
            </h2>
            {myPayments.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                {t("Aún no has registrado pagos.", "You have not registered any payments yet.")}
              </p>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {myPayments.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-white/10 bg-[#070B14]/80 p-4 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white uppercase">
                        {p.method.replace("_", " ")} · {p.monthKey}
                      </span>
                      {p.paymentConceptLabel && (
                        <span className="rounded-md bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">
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
                        Banco: {p.bank} · Ref: <span className="font-mono">{p.reference}</span>
                      </p>
                    )}
                    {p.documentId && (
                      <p className="text-slate-400">
                        Cédula: {p.documentId} {p.phone ? `· Tel: ${p.phone}` : ""}
                      </p>
                    )}
                    {p.cashPhotoDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.cashPhotoDataUrl}
                        alt="Foto efectivo"
                        className="mt-2 h-24 w-auto rounded-lg border border-white/10 object-cover"
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => generatePaymentReceiptPdf(p, athlete.category)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                      >
                        📄 {t("Descargar Recibo", "Download Receipt")}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          generatePaymentReceiptPdf(p, athlete.category, { print: true })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/15 cursor-pointer"
                      >
                        🖨️ {t("Imprimir", "Print")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {athlete.profileCompleted && activeTab === "solicitudes" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSubmitRequest}
            className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-bold text-white">
                {t("Solicitar Uniformes o Materiales", "Request Uniforms or Materials")}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t(
                  "Los entrenadores recibirán un aviso inmediato de tu solicitud.",
                  "Coaches will receive an immediate notice of your request."
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-2">
                {t("Artículo / Material *", "Item / Material *")}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {MATERIAL_TYPES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setReqType(item)}
                    className={`rounded-xl border py-2.5 px-3 text-xs font-bold transition-all cursor-pointer ${
                      reqType === item
                        ? "border-[#9D5BB8] bg-[#7E3D97]/30 text-purple-200"
                        : "border-white/15 bg-[#070B14] text-slate-300 hover:text-white"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Talla / Especificación *", "Size / Specification *")}
                </label>
                <input
                  type="text"
                  required
                  value={reqDetail}
                  onChange={(e) => setReqDetail(e.target.value)}
                  placeholder={t("Ej. Talla M / Calzado 38 / Color morado", "E.g. Size M / Shoe 38 / Purple")}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {t("Cantidad *", "Qty *")}
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={reqQty}
                  onChange={(e) => setReqQty(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {t("Observaciones (opcional)", "Notes (optional)")}
              </label>
              <textarea
                rows={2}
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder={t("Detalles para tu entrenamiento...", "Training details...")}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            {reqSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {reqSuccess}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#7E3D97] py-3 text-sm font-bold text-white hover:bg-[#914BAE] cursor-pointer"
            >
              {t("Enviar Solicitud a Entrenadores", "Send Request to Coaches")}
            </button>
          </form>

          <div className="rounded-3xl border border-white/10 bg-[#0D1322] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">
              {t("Mis Solicitudes", "My Requests")} ({myRequests.length})
            </h2>
            {myRequests.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                {t("No tienes solicitudes registradas.", "No requests submitted yet.")}
              </p>
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {myRequests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-white/10 bg-[#070B14]/80 p-4 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">
                        {r.itemType} (x{r.quantity})
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === "entregado"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : r.status === "aprobado"
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-amber-400/20 text-amber-300"
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <p className="text-slate-300">{r.detail}</p>
                    {r.notes && <p className="text-slate-400">{r.notes}</p>}
                    {(r.estimatedCost !== undefined || r.deliveryDate || r.coachResponse) && (
                      <div className="mt-2 rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 space-y-1.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                          {t("Respuesta del Entrenador", "Coach Feedback")}
                        </p>
                        <div className="flex flex-wrap gap-3 text-slate-100">
                          {r.estimatedCost !== undefined && (
                            <span>
                              💰 {t("Costo:", "Cost:")}{" "}
                              <strong className="text-emerald-300">
                                ${r.estimatedCost.toFixed(2)}
                              </strong>
                            </span>
                          )}
                          {r.deliveryDate && (
                            <span>
                              📅 {t("Entrega estimada:", "Est. delivery:")}{" "}
                              <strong className="text-amber-300">{r.deliveryDate}</strong>
                            </span>
                          )}
                        </div>
                        {r.coachResponse && (
                          <p className="text-slate-200">{r.coachResponse}</p>
                        )}
                        {r.estimatedCost !== undefined && r.status !== "entregado" && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentConcept("solicitud_material");
                              setSelectedRequestId(r.id);
                              setPayAmount(String(r.estimatedCost));
                              setActiveTab("pagos");
                            }}
                            className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                          >
                            💳 {t(`Pagar Material ($${r.estimatedCost.toFixed(2)})`, `Pay Material ($${r.estimatedCost.toFixed(2)})`)}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Aviso flotante de Pago de Inscripción al guardar perfil */}
      {showEnrollmentNoticeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowEnrollmentNoticeModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-amber-400/50 bg-[#0B1120] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  {t("Aviso Importante de Inscripción", "Important Enrollment Notice")}
                </span>
                <h3 className="mt-2 text-lg font-extrabold text-white">
                  {t("¡Perfil guardado! Falta pagar tu Inscripción", "Profile saved! Enrollment payment required")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrollmentNoticeModal(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs text-amber-100 space-y-2">
              <p>
                {t(
                  "Para completar formalmente tu ingreso en SYNERGIA ALL STARS debes cancelar el monto de Inscripción.",
                  "To formally complete your onboarding at SYNERGIA ALL STARS you must pay the Enrollment fee."
                )}
              </p>
              <p className="font-bold text-white">
                {t("Monto de Inscripción:", "Enrollment Fee:")}{" "}
                <span className="font-mono text-amber-300 text-sm">
                  ${athleteEnrollmentFee.toFixed(2)}
                </span>
              </p>
              <p className="text-[11px] text-amber-200/90">
                {t(
                  "Nota: Este pago de inscripción es adicional y aparte de la mensualidad regular.",
                  "Note: This enrollment fee is separate from the regular monthly fee."
                )}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowEnrollmentNoticeModal(false);
                  setActiveTab("pagos");
                  setPaymentConcept("inscripcion");
                  setPayAmount(String(athleteEnrollmentFee));
                  setShowPaymentMethodsModal(true);
                }}
                className="flex-1 rounded-xl bg-amber-400 py-2.5 px-4 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                {t("Ir a Pagar Inscripción", "Go to Pay Enrollment")}
              </button>
              <button
                type="button"
                onClick={() => setShowEnrollmentNoticeModal(false)}
                className="rounded-xl border border-white/15 bg-white/5 py-2.5 px-4 text-xs font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                {t("Entendido", "Got it")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ventana Flotante: Métodos de Pago (Pago Móvil, Efectivo $, Zelle $) */}
      {showPaymentMethodsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowPaymentMethodsModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#4CE4D4]/40 bg-[#0B1120] p-5 sm:p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="inline-block rounded-full bg-[#00B7A4]/20 border border-[#4CE4D4]/30 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#4CE4D4]">
                  PAGOS 2026 · SYNERGIA ALL STARS
                </span>
                <h3 className="mt-1 text-lg sm:text-xl font-extrabold text-white">
                  {t("Métodos de Pago", "Payment Methods")}
                </h3>
                <p className="text-xs text-slate-400">
                  {t(
                    "Selecciona el método para copiar los datos, tomar foto al billete o solicitar el correo Zelle.",
                    "Select a method to copy details, take a bill photo, or request the Zelle email."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentMethodsModal(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Selector de Métodos en la ventana flotante */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setModalPaymentTab("pago_movil")}
                className={`rounded-2xl border p-3 text-center transition-all cursor-pointer ${
                  modalPaymentTab === "pago_movil"
                    ? "border-[#4CE4D4] bg-[#00B7A4]/20 text-white shadow-lg shadow-[#00B7A4]/15"
                    : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                }`}
              >
                <p className="text-xs sm:text-sm font-extrabold">PAGO MÓVIL</p>
                <p className="text-[10px] text-slate-300 mt-0.5">Banco de Venezuela</p>
              </button>

              <button
                type="button"
                onClick={() => setModalPaymentTab("efectivo")}
                className={`rounded-2xl border p-3 text-center transition-all cursor-pointer ${
                  modalPaymentTab === "efectivo"
                    ? "border-amber-400 bg-amber-500/20 text-white shadow-lg shadow-amber-500/15"
                    : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                }`}
              >
                <p className="text-xs sm:text-sm font-extrabold">EFECTIVO $</p>
                <p className="text-[10px] text-slate-300 mt-0.5">{t("Foto del billete", "Bill photo")}</p>
              </button>

              <button
                type="button"
                onClick={() => setModalPaymentTab("zelle")}
                className={`rounded-2xl border p-3 text-center transition-all cursor-pointer ${
                  modalPaymentTab === "zelle"
                    ? "border-purple-400 bg-purple-500/20 text-white shadow-lg shadow-purple-500/15"
                    : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                }`}
              >
                <p className="text-xs sm:text-sm font-extrabold">ZELLE $</p>
                <p className="text-[10px] text-slate-300 mt-0.5">{t("Consultar cuenta", "Request email")}</p>
              </button>

              <button
                type="button"
                onClick={() => setModalPaymentTab("binance")}
                className={`rounded-2xl border p-3 text-center transition-all cursor-pointer ${
                  modalPaymentTab === "binance"
                    ? "border-yellow-400 bg-yellow-500/20 text-white shadow-lg shadow-yellow-500/15"
                    : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                }`}
              >
                <p className="text-xs sm:text-sm font-extrabold">BINANCE</p>
                <p className="text-[10px] text-slate-300 mt-0.5">USDT · Pay ID</p>
              </button>
            </div>

            {/* 1. PAGO MÓVIL */}
            {modalPaymentTab === "pago_movil" && (
              <div className="rounded-2xl border border-[#4CE4D4]/30 bg-[#070B14]/90 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4CE4D4]">
                      {t("Datos Predeterminados de Pago Móvil", "Default Pago Móvil Details")}
                    </p>
                    <h4 className="text-base font-extrabold text-white mt-0.5">
                      Banco de Venezuela
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPagoMovil}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00B7A4] px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-[#4CE4D4] cursor-pointer"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
                    </svg>
                    {copiedPagoMovil
                      ? t("¡Datos copiados!", "Details copied!")
                      : t("Copiar todos los datos", "Copy all details")}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#0D1322] p-3">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                      Banco
                    </span>
                    <span className="text-sm font-extrabold text-white">
                      Banco de Venezuela
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0D1322] p-3">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                      C.I
                    </span>
                    <span className="font-mono text-sm font-extrabold text-white">
                      25527785
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0D1322] p-3">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                      Tlf
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#4CE4D4]">
                      0424-1535062
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                  {t(
                    "Importante: Al enviar tu Pago Móvil, el monto en bolívares debe ser calculado según la tasa Euro del Banco Central de Venezuela (BCV).",
                    "Important: When sending Pago Móvil, the amount in bolivars must be calculated using the Central Bank of Venezuela (BCV) Euro rate."
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod("pago_movil");
                      setPayBank("Banco de Venezuela");
                      setShowPaymentMethodsModal(false);
                    }}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
                  >
                    {t("Usar Pago Móvil en el formulario", "Use Pago Móvil in form")}
                  </button>
                </div>
              </div>
            )}

            {/* 2. EFECTIVO $ (Cámara en vivo para foto del billete) */}
            {modalPaymentTab === "efectivo" && (
              <div className="rounded-2xl border border-amber-400/35 bg-[#070B14]/90 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      EFECTIVO $ · {t("Foto obligatoria del billete", "Required bill photo")}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {t(
                        "Todo pago en $ deberá tener su foto tomada al momento del pago en físico.",
                        "All cash $ payments must include a photo of the bill at the moment of payment."
                      )}
                    </p>
                  </div>
                  {!cashCameraActive && (
                    <button
                      type="button"
                      onClick={startCashCamera}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300 cursor-pointer shrink-0"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                      </svg>
                      {t("Abrir Cámara", "Open Camera")}
                    </button>
                  )}
                </div>

                {cashCameraError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                    {cashCameraError}
                  </div>
                )}

                {cashCameraActive && (
                  <div className="space-y-3">
                    <div className="overflow-hidden rounded-2xl border border-amber-400/40 bg-black">
                      <video
                        ref={cashVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full max-h-72 object-cover"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={captureBillPhoto}
                        className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        {t("Tomar Foto al Billete", "Capture Bill Photo")}
                      </button>
                      <button
                        type="button"
                        onClick={stopCashCamera}
                        className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        {t("Cancelar", "Cancel")}
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <label className="block text-[11px] font-semibold text-slate-300">
                    {t(
                      "O selecciona / toma la foto directamente desde tu dispositivo:",
                      "Or select / take the photo directly from your device:"
                    )}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      handleCashPhotoUpload(e);
                      setPayMethod("efectivo");
                    }}
                    className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-amber-400/20 file:px-3 file:py-2 file:text-xs file:font-bold file:text-amber-300"
                  />
                </div>

                {payCashPhoto && (
                  <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                    <p className="text-xs font-bold text-emerald-300">
                      {t("Foto del billete lista para enviar:", "Bill photo ready to submit:")}
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={payCashPhoto}
                      alt="Foto del billete"
                      className="max-h-48 w-auto rounded-xl border border-white/15 object-cover"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayMethod("efectivo");
                          setShowPaymentMethodsModal(false);
                        }}
                        className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        {t("Usar esta foto en el pago", "Use this photo in payment")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPayCashPhoto("");
                          startCashCamera();
                        }}
                        className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        {t("Tomar otra foto", "Retake photo")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. ZELLE $ (Mensaje al Administrador / Entrenador) */}
            {modalPaymentTab === "zelle" && (
              <div className="rounded-2xl border border-purple-400/35 bg-[#070B14]/90 p-5 space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-purple-300">
                    ZELLE $ · {t("Consultar cuenta al momento del pago", "Request account at payment time")}
                  </p>
                  <p className="text-xs text-slate-300 mt-1">
                    {t(
                      "Envía un mensaje al Administrador o Entrenador para que te envíe el correo solicitado para realizar el Zelle.",
                      "Send a message to the Administrator or Coach so they can provide the Zelle email."
                    )}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-200">
                    {t("Mensaje para el Administrador / Entrenador (opcional)", "Message for Administrator / Coach (optional)")}
                  </label>
                  <textarea
                    rows={2}
                    value={zelleCustomMessage}
                    onChange={(e) => setZelleCustomMessage(e.target.value)}
                    placeholder={t(
                      `Ej. Hola, solicito el correo de Zelle para pagar el mes ${payMonth} de ${athlete.fullName} (${athlete.category}).`,
                      `E.g. Hi, I'm requesting the Zelle email for ${athlete.fullName} (${athlete.category}) - ${payMonth}.`
                    )}
                    className="w-full rounded-xl border border-white/15 bg-[#0D1322] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleRequestZelleEmail}
                    className="inline-flex items-center gap-2 rounded-xl bg-purple-500 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-purple-400 cursor-pointer"
                  >
                    {t("Solicitar correo Zelle al Admin / Entrenador", "Request Zelle Email from Admin / Coach")}
                  </button>
                  <a
                    href={`https://wa.me/584223850307?text=${encodeURIComponent(
                      `Hola, soy ${athlete.fullName} (${athlete.category}). Solicito el correo para realizar el pago por Zelle correspondiente a ${payMonth}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    {t("Solicitar por WhatsApp (0422-3850307)", "Request via WhatsApp (0422-3850307)")}
                  </a>
                </div>

                {zelleSentFeedback && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    {zelleSentFeedback}
                  </div>
                )}

                {/* Historial de solicitudes Zelle del atleta y respuesta del Admin */}
                {(state.zelleRequests ?? []).filter((z) => z.athleteId === athlete.athleteId).length > 0 && (
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {t("Tus solicitudes de correo Zelle", "Your Zelle email requests")}
                    </p>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {(state.zelleRequests ?? [])
                        .filter((z) => z.athleteId === athlete.athleteId)
                        .map((z) => (
                          <div
                            key={z.id}
                            className="rounded-xl border border-white/10 bg-[#0D1322] p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] text-slate-400">
                                {new Date(z.createdAt).toLocaleString("es-VE")}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                  z.status === "respondido"
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-amber-500/20 text-amber-300"
                                }`}
                              >
                                {z.status === "respondido"
                                  ? t("Respondido", "Answered")
                                  : t("Pendiente", "Pending")}
                              </span>
                            </div>
                            <p className="text-slate-300">{z.message}</p>
                            {z.zelleEmail && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2">
                                <div>
                                  <span className="block text-[10px] text-emerald-200">
                                    {t("Correo Zelle asignado:", "Assigned Zelle email:")}
                                  </span>
                                  <span className="font-mono font-extrabold text-white">
                                    {z.zelleEmail}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await copyTextToClipboard(z.zelleEmail || "");
                                    setCopiedZelleEmailId(z.id);
                                    setTimeout(() => setCopiedZelleEmailId(null), 2000);
                                  }}
                                  className="rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                                >
                                  {copiedZelleEmailId === z.id
                                    ? t("¡Copiado!", "Copied!")
                                    : t("Copiar correo", "Copy email")}
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod("zelle");
                      setPayBank("Zelle");
                      setShowPaymentMethodsModal(false);
                    }}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
                  >
                    {t("Registrar pago Zelle en el formulario", "Submit Zelle payment in form")}
                  </button>
                </div>
              </div>
            )}

            {/* 4. BINANCE */}
            {modalPaymentTab === "binance" && (
              <div className="rounded-2xl border border-yellow-400/35 bg-[#070B14]/90 p-5 space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-yellow-300">
                    {t("Datos de Binance Pay", "Binance Pay Details")}
                  </p>
                  <h4 className="text-base font-extrabold text-white mt-0.5">
                    Binance · USDT
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#0D1322] p-3.5 flex flex-col justify-between gap-2.5">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                        Correo
                      </span>
                      <span className="font-mono text-sm font-extrabold text-white break-all">
                        danimanza.96@gmail.com
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyBinance("email")}
                      className="self-start rounded-lg bg-yellow-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:bg-yellow-300 cursor-pointer"
                    >
                      {copiedBinanceField === "email"
                        ? t("¡Correo copiado!", "Email copied!")
                        : t("Copiar correo", "Copy email")}
                    </button>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0D1322] p-3.5 flex flex-col justify-between gap-2.5">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                        ID
                      </span>
                      <span className="font-mono text-sm font-extrabold text-yellow-300">
                        727231581
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyBinance("id")}
                      className="self-start rounded-lg bg-yellow-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:bg-yellow-300 cursor-pointer"
                    >
                      {copiedBinanceField === "id"
                        ? t("¡ID copiado!", "ID copied!")
                        : t("Copiar ID", "Copy ID")}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod("binance");
                      setPayBank("Binance");
                      setShowPaymentMethodsModal(false);
                    }}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
                  >
                    {t("Usar Binance en el formulario", "Use Binance in form")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visor flotante de Flyer en Agenda de Eventos */}
      {athleteFlyerModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setAthleteFlyerModal(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-[24px] border border-white/15 bg-[#0B1120] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <p className="truncate text-sm font-bold text-white">
                {athleteFlyerModal.title}
              </p>
              <button
                type="button"
                onClick={() => setAthleteFlyerModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex items-center justify-center bg-[#070B14] p-4 max-h-[78vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={athleteFlyerModal.url}
                alt={athleteFlyerModal.title}
                className="max-h-[70vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
