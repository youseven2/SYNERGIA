export type ApplicationStatus =
  | "nuevo"
  | "cita_asignada"
  | "evaluado"
  | "formalizado";

export interface EvaluationActivity {
  id: string;
  description: string;
  weight: number;
}

export interface EvaluationFormTemplate {
  id: string;
  name: string;
  category: string;
  isDefault?: boolean;
  activities: EvaluationActivity[];
}

export interface ActivityScore {
  activityId: string;
  description: string;
  weight: number;
  checked: boolean;
  score: number;
}

export interface AthleteEvaluation {
  formId: string;
  formName: string;
  category: string;
  evaluatedAt: string;
  items: ActivityScore[];
  totalScore: number;
  maxScore: number;
  coachNotes: string;
}

export interface RegistrationApplication {
  id: string;
  trackingCode: string;
  createdAt: string;
  birthDate: string;
  age: number;
  isMinor: boolean;
  isUnderNine: boolean;
  repName?: string;
  repDocumentId?: string;
  repRelationship?: string;
  repPhone?: string;
  repEmail?: string;
  fullName: string;
  documentId: string;
  email: string;
  phone: string;
  notes: string;
  status: ApplicationStatus;
  appointmentDate?: string;
  appointmentTime?: string;
  assignedFormId?: string;
  assignedCategory?: string;
  assignedPosition?: string;
  evaluation?: AthleteEvaluation;
  evaluationHistory?: AthleteEvaluation[];
}

export interface AthleteProfile {
  athleteId: string; // Cedula + correlativo, ej. V-28450123-001
  correlativeNumber: number;
  applicationId: string;
  username: string; // Inicial del nombre + apellido
  password: string; // Clave provisional "123456"
  mustChangePassword: boolean;
  fullName: string;
  documentId: string;
  birthDate: string;
  age: number;
  isMinor: boolean;
  repName?: string;
  repDocumentId?: string;
  repPhone?: string;
  repSecondaryPhone?: string;
  email: string;
  phone: string;
  category: string;
  position: string;
  // Datos de perfil y salud completados por el atleta
  bloodType: string;
  hasMedicalCondition?: boolean;
  medicalConditionDetail?: string;
  hasAllergies: boolean;
  allergiesDetail: string;
  medications: string;
  medicalNotes: string;
  homeAddress: string;
  emergencyContact: string;
  emergencyPhone: string;
  clubJoinDate?: string;
  photoDataUrl: string;
  athleteIdDocName?: string;
  athleteIdDocDataUrl?: string;
  repIdDocName?: string;
  repIdDocDataUrl?: string;
  acceptedTerms?: boolean;
  acceptedWaiver?: boolean;
  profileCompleted: boolean;
  formalizedAt: string;
}

export interface SystemUser {
  username: string;
  password: string;
  role: string;
  fullName: string;
  accessLevel?: "admin" | "estandar";
  mustChangePassword?: boolean;
  allowedGroups?: string[];
}

export type PaymentMethod =
  | "transferencia"
  | "pago_movil"
  | "efectivo"
  | "zelle"
  | "binance";
export type PaymentStatus = "pendiente" | "aprobado" | "rechazado";

export interface ZelleRequest {
  id: string;
  athleteId: string;
  athleteName: string;
  category: string;
  message: string;
  status: "pendiente" | "respondido";
  zelleEmail?: string;
  respondedBy?: string;
  respondedAt?: string;
  createdAt: string;
}

export interface AthletePayment {
  id: string;
  athleteId: string;
  athleteName: string;
  monthKey: string; // YYYY-MM
  method: PaymentMethod;
  amount: number;
  bank?: string;
  reference?: string;
  documentId?: string;
  phone?: string;
  cashPhotoDataUrl?: string;
  notes?: string;
  status: PaymentStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  paymentConcept?: "mensualidad" | "inscripcion" | "solicitud_material" | "actividad_especial";
  paymentConceptLabel?: string;
  relatedRequestId?: string;
  relatedChargeId?: string;
  paymentPlan?: "completo" | "abono";
  installmentTotal?: 1 | 2 | 3;
  installmentNumber?: number;
}

export interface PaymentNotification {
  id: string;
  athleteId: string;
  monthKey: string;
  dayTag?: string; // YYYY-MM-05 | YYYY-MM-10 | YYYY-MM-15
  message: string;
  createdAt: string;
  read: boolean;
}

export interface AttendanceRecord {
  id: string;
  athleteId: string;
  athleteName: string;
  category: string;
  timestamp: string;
  dateKey: string; // YYYY-MM-DD
  method: "qr" | "manual";
  recordedBy: string;
}

export type MaterialType = "Uniforme" | "Zapatos" | "Lazos" | "Otro material";
export type RequestStatus = "pendiente" | "aprobado" | "entregado";

export interface MaterialRequest {
  id: string;
  athleteId: string;
  athleteName: string;
  category: string;
  itemType: MaterialType;
  detail: string;
  quantity: number;
  notes: string;
  status: RequestStatus;
  createdAt: string;
  estimatedCost?: number;
  deliveryDate?: string;
  coachResponse?: string;
}

export interface SpecialCharge {
  id: string;
  title: string;
  description?: string;
  amount: number;
  dueDate?: string;
  allowInstallments?: boolean;
  maxInstallments?: 2 | 3;
  targetGroups?: string[];
  createdAt: string;
  createdBy: string;
}

export interface SynergiaEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  time: string;
  location: string;
  description: string;
  category: string;
  flyerDataUrl?: string;
  targetCategories?: string[]; // ["TODAS"] o categorías específicas
  reminderDaysBefore?: number;
}

export interface EventNotification {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  reminderDaysBefore: number;
  targetCategories: string[];
  message: string;
  flyerDataUrl?: string;
  createdAt: string;
  readByAthleteIds: string[];
}

export type AuditActionType =
  | "INGRESO"
  | "CIERRE_SESION"
  | "CREACION"
  | "MODIFICACION"
  | "ELIMINACION"
  | "EVALUACION";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorUsername: string;
  actorName: string;
  actorRole: string;
  action: AuditActionType;
  module: string;
  detail: string;
}

export type DebitCategory =
  | "Factura"
  | "Recibo"
  | "Sueldos y Salarios"
  | "Gasto Especial / Extraordinario";

export interface AccountingCreditEntry {
  id: string;
  monthKey: string;
  date: string;
  concept: string;
  source: string;
  amount: number;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface AccountingDebitEntry {
  id: string;
  monthKey: string;
  date: string;
  category: DebitCategory;
  documentNumber?: string;
  beneficiary: string;
  concept: string;
  amount: number;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface CoachCarnetProfile {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  documentId: string;
  specialty: string;
  bloodType: string;
  phone: string;
  photoDataUrl?: string;
  coachCode: string;
  createdAt: string;
}

export interface DropRequest {
  id: string;
  athleteId: string;
  athleteName: string;
  category: string;
  reason?: string;
  requestedAt: string;
  status: "pendiente" | "procesada";
}

export interface YearEndPhoto {
  id: string;
  imageDataUrl: string;
  caption?: string;
  uploadedBy?: string;
  createdAt: string;
}

export interface GroupFeeConfig {
  monthlyFee: number;
  enrollmentFee: number;
}

export interface SynergiaState {
  applications: RegistrationApplication[];
  forms: EvaluationFormTemplate[];
  athletes: AthleteProfile[];
  systemUsers: SystemUser[];
  monthlyFee: number;
  enrollmentFee?: number;
  groupFees?: Record<string, GroupFeeConfig>;
  allowMonthlyAbono?: boolean;
  payments: AthletePayment[];
  paymentNotifications: PaymentNotification[];
  materialRequests: MaterialRequest[];
  events: SynergiaEvent[];
  eventNotifications: EventNotification[];
  attendanceRecords: AttendanceRecord[];
  auditLogs: AuditLogEntry[];
  specialCredits?: AccountingCreditEntry[];
  debitExpenses?: AccountingDebitEntry[];
  specialCharges?: SpecialCharge[];
  zelleRequests?: ZelleRequest[];
  coachCarnets?: CoachCarnetProfile[];
  dropRequests?: DropRequest[];
  yearEndPhotos?: YearEndPhoto[];
  _updatedAt?: number;
  _version?: number;
}

export const DEFAULT_EVENTS: SynergiaEvent[] = [
  {
    id: "ev-1",
    date: "2026-11-28",
    title: "Copa Nacional All Star · Exhibición de Rutinas",
    time: "09:00 am – 04:00 pm",
    location: "Los Dos Caminos, Av. El Centro",
    description: "Presentación oficial de rutinas All Star ante jueces y familiares.",
    category: "Competencia",
  },
  {
    id: "ev-2",
    date: "2026-12-05",
    title: "Evaluación de Ingreso · Nuevos Aspirantes",
    time: "10:00 am – 01:00 pm",
    location: "Los Dos Caminos / Bellas Artes",
    description: "Jornada de evaluación física y técnica para nuevos ingresos.",
    category: "Evaluación",
  },
  {
    id: "ev-3",
    date: "2026-12-12",
    title: "Gala Navideña SYNERGIA ALL STARS",
    time: "03:00 pm – 06:30 pm",
    location: "Bellas Artes, Galería de Arte Nacional",
    description: "Exhibición especial de cierre de año con todos los grupos.",
    category: "Evento Especial",
  },
];

export const CHEER_CATEGORIES = [
  "MINI ROYALTY (4 a 7 años · Los Dos Caminos)",
  "GLOW FIRE (5 a 10 años · Los Dos Caminos)",
  "STAR BLITZ (8 a 15 años · Los Dos Caminos)",
  "YOUTH N1.1 PREP (7 a 13 años · Los Dos Caminos)",
  "YOUTH N1 ELITE (7 a 13 años · Los Dos Caminos)",
  "JUNIOR N2 (9 a 16 años · Los Dos Caminos)",
  "STORMBREAKER (17 años en adelante · Los Dos Caminos)",
  "MINI TITANS (4 a 7 años · Bellas Artes)",
  "NOVA LEGACY (7 a 13 años · Bellas Artes)",
  "STARFIRE (8 a 15 años · Bellas Artes)",
];

export const CHEER_POSITIONS = [
  "Flyer (Aérea)",
  "Base",
  "Backspot / Spotter",
  "Frontspot",
  "Tumbling / Gimnasia",
];

const STORAGE_KEY = "synergia_all_stars_state_v1";

export const DEFAULT_SYSTEM_USERS: SystemUser[] = [
  {
    username: "admin",
    password: "Qwerty123.",
    role: "Administrador",
    fullName: "Administrador SYNERGIA",
    accessLevel: "admin",
  },
  {
    username: "felix",
    password: "123456",
    role: "Administrador / Entrenador",
    fullName: "Felix",
    accessLevel: "admin",
    mustChangePassword: true,
  },
  {
    username: "daniela",
    password: "123456",
    role: "Administrador / Entrenador",
    fullName: "Daniela",
    accessLevel: "admin",
    mustChangePassword: true,
  },
];

const DEFAULT_FORMS: EvaluationFormTemplate[] = [
  {
    id: "form-default-nivel-1",
    name: "Evaluación General Nivel 1 (Iniciación)",
    category: "Tiny & Mini All Stars (Nivel 1)",
    isDefault: true,
    activities: [
      { id: "act-1", description: "Coordinación rítmica y conteo musical", weight: 25 },
      { id: "act-2", description: "Flexibilidad básica (Split y puente)", weight: 25 },
      { id: "act-3", description: "Saltos básicos (T-Jump / Toe Touch)", weight: 25 },
      { id: "act-4", description: "Actitud, postura y trabajo en equipo", weight: 25 },
    ],
  },
  {
    id: "form-default-competitivo",
    name: "Evaluación Competitiva (Niveles 2 – 5)",
    category: "Junior All Stars (Nivel 2 – 3)",
    isDefault: true,
    activities: [
      { id: "act-c1", description: "Técnica de Stunts (Base / Flyer / Backspot)", weight: 30 },
      { id: "act-c2", description: "Tumbling en piso (Rondada / Flic-flac)", weight: 30 },
      { id: "act-c3", description: "Altura y técnica de saltos (Toe Touch / Pike)", weight: 20 },
      { id: "act-c4", description: "Resistencia física y proyección escénica", weight: 20 },
    ],
  },
];

export function calculateAge(birthDateStr: string): number | null {
  if (!birthDateStr) return null;
  const birth = new Date(`${birthDateStr}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < birth.getDate())
  ) {
    age--;
  }
  return age >= 0 ? age : null;
}

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function generateAthleteUsername(
  fullName: string,
  existingAthletes: AthleteProfile[]
): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const firstInitial = parts[0] ? normalizeText(parts[0]).slice(0, 1) : "a";
  const lastName =
    parts.length > 1 ? normalizeText(parts[parts.length - 1]) : "atleta";
  const base = `${firstInitial}${lastName}`;

  let candidate = base;
  let counter = 2;
  while (existingAthletes.some((a) => a.username === candidate)) {
    candidate = `${base}${counter}`;
    counter++;
  }
  return candidate;
}

export function generateAthleteId(
  documentId: string,
  existingAthletes: AthleteProfile[]
): { athleteId: string; correlativeNumber: number } {
  const correlativeNumber = existingAthletes.length + 1;
  const cleanDoc = documentId.trim().toUpperCase().replace(/\s+/g, "");
  const padded = String(correlativeNumber).padStart(3, "0");
  return {
    athleteId: `${cleanDoc}-${padded}`,
    correlativeNumber,
  };
}

function migrateUsername(username: string): string {
  return (username || "").trim().toLowerCase() === "tflores"
    ? "tsuchmolin"
    : username;
}

function mergeSystemUsers(existing?: SystemUser[]): SystemUser[] {
  const list = Array.isArray(existing)
    ? existing.map((u) => ({ ...u, username: migrateUsername(u.username) }))
    : [];
  for (const def of DEFAULT_SYSTEM_USERS) {
    const idx = list.findIndex(
      (u) => u.username.toLowerCase() === def.username.toLowerCase()
    );
    if (idx === -1) {
      list.push(def);
    } else if (def.username === "admin") {
      list[idx] = { ...list[idx], password: def.password };
    }
  }
  return list;
}

export function authenticateSystemUser(
  state: SynergiaState,
  username: string,
  password: string
): SystemUser | null {
  const cleanUser = username.trim().toLowerCase();
  const users = mergeSystemUsers(state.systemUsers);
  return (
    users.find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === password
    ) ?? null
  );
}

export function createRecordId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function appendAuditLog(
  state: SynergiaState,
  entry: Omit<AuditLogEntry, "id" | "timestamp">
): SynergiaState {
  const newLog: AuditLogEntry = {
    id: createRecordId("LOG"),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  return {
    ...state,
    auditLogs: [newLog, ...(state.auditLogs ?? [])].slice(0, 500),
  };
}

export function loadSynergiaState(): SynergiaState {
  if (typeof window === "undefined") {
    return {
      applications: [],
      forms: DEFAULT_FORMS,
      athletes: [],
      systemUsers: DEFAULT_SYSTEM_USERS,
      monthlyFee: 30,
      enrollmentFee: 30,
      allowMonthlyAbono: true,
      payments: [],
      paymentNotifications: [],
      materialRequests: [],
      events: DEFAULT_EVENTS,
      eventNotifications: [],
      attendanceRecords: [],
      auditLogs: [],
      specialCredits: [],
      debitExpenses: [],
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial: SynergiaState = {
        applications: [],
        forms: DEFAULT_FORMS,
        athletes: [],
        systemUsers: DEFAULT_SYSTEM_USERS,
        monthlyFee: 30,
      enrollmentFee: 30,
      allowMonthlyAbono: true,
        payments: [],
        paymentNotifications: [],
        materialRequests: [],
        events: DEFAULT_EVENTS,
        eventNotifications: [],
        attendanceRecords: [],
        auditLogs: [],
        specialCredits: [],
        debitExpenses: [],
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<SynergiaState>;
    const merged: SynergiaState = {
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      forms:
        Array.isArray(parsed.forms) && parsed.forms.length > 0
          ? parsed.forms
          : DEFAULT_FORMS,
      athletes: Array.isArray(parsed.athletes)
        ? parsed.athletes.map((a) => ({
            ...a,
            username: migrateUsername(a.username),
            fullName: (a.fullName || "").trim().toUpperCase(),
          }))
        : [],
      systemUsers: mergeSystemUsers(parsed.systemUsers),
      monthlyFee:
        typeof parsed.monthlyFee === "number" && parsed.monthlyFee > 0
          ? parsed.monthlyFee
          : 30,
      enrollmentFee:
        typeof parsed.enrollmentFee === "number" && parsed.enrollmentFee > 0
          ? parsed.enrollmentFee
          : 30,
      groupFees:
        parsed.groupFees && typeof parsed.groupFees === "object"
          ? parsed.groupFees
          : {},
      allowMonthlyAbono:
        typeof parsed.allowMonthlyAbono === "boolean"
          ? parsed.allowMonthlyAbono
          : true,
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      paymentNotifications: Array.isArray(parsed.paymentNotifications)
        ? parsed.paymentNotifications
        : [],
      materialRequests: Array.isArray(parsed.materialRequests)
        ? parsed.materialRequests
        : [],
      events: Array.isArray(parsed.events) ? parsed.events : DEFAULT_EVENTS,
      eventNotifications: Array.isArray(parsed.eventNotifications)
        ? parsed.eventNotifications
        : [],
      attendanceRecords: Array.isArray(parsed.attendanceRecords)
        ? parsed.attendanceRecords
        : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      specialCredits: Array.isArray(parsed.specialCredits)
        ? parsed.specialCredits
        : [],
      debitExpenses: Array.isArray(parsed.debitExpenses)
        ? parsed.debitExpenses
        : [],
      specialCharges: Array.isArray(parsed.specialCharges)
        ? parsed.specialCharges
        : [],
      zelleRequests: Array.isArray(parsed.zelleRequests)
        ? parsed.zelleRequests
        : [],
      coachCarnets: Array.isArray(parsed.coachCarnets)
        ? parsed.coachCarnets
        : [],
      dropRequests: Array.isArray(parsed.dropRequests)
        ? parsed.dropRequests
        : [],
      yearEndPhotos: Array.isArray(parsed.yearEndPhotos)
        ? parsed.yearEndPhotos
        : [],
      _updatedAt:
        typeof parsed._updatedAt === "number" ? parsed._updatedAt : undefined,
      _version:
        typeof parsed._version === "number" ? parsed._version : undefined,
    };
    if (typeof merged._version === "number" && merged._version > lastKnownServerVersion) {
      lastKnownServerVersion = merged._version;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return {
      applications: [],
      forms: DEFAULT_FORMS,
      athletes: [],
      systemUsers: DEFAULT_SYSTEM_USERS,
      monthlyFee: 30,
      enrollmentFee: 30,
      allowMonthlyAbono: true,
      payments: [],
      paymentNotifications: [],
      materialRequests: [],
      events: DEFAULT_EVENTS,
      eventNotifications: [],
      attendanceRecords: [],
      auditLogs: [],
      specialCredits: [],
      debitExpenses: [],
      specialCharges: [],
      zelleRequests: [],
      coachCarnets: [],
    };
  }
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

export interface AthletePaymentStatusInfo {
  currentMonth: string;
  previousMonth: string;
  paidCurrentMonth: boolean;
  paidPreviousMonth: boolean;
  paidAmountCurrentMonth: number;
  remainingCurrentMonth: number;
  hasPartialAbono: boolean;
  consecutiveUnpaidMonths: number;
  isOverdue: boolean;
  isSuspended: boolean;
}

export function getGroupFees(
  state: SynergiaState,
  category: string
): GroupFeeConfig {
  const defaultMonthly = state.monthlyFee || 30;
  const defaultEnrollment = state.enrollmentFee ?? 30;
  const custom = state.groupFees?.[category];
  return {
    monthlyFee:
      custom && typeof custom.monthlyFee === "number" && custom.monthlyFee > 0
        ? custom.monthlyFee
        : defaultMonthly,
    enrollmentFee:
      custom && typeof custom.enrollmentFee === "number" && custom.enrollmentFee > 0
        ? custom.enrollmentFee
        : defaultEnrollment,
  };
}

export function getAthletePaymentStatus(
  state: SynergiaState,
  athlete: AthleteProfile,
  referenceDate: Date = new Date()
): AthletePaymentStatusInfo {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, "0");
  const currentMonth = `${y}-${m}`;
  const previousMonth = getPreviousMonthKey(currentMonth);
  const twoMonthsAgo = getPreviousMonthKey(previousMonth);
  const fee = getGroupFees(state, athlete.category).monthlyFee;

  const approvedFor = (mk: string) =>
    state.payments
      .filter(
        (p) =>
          p.athleteId === athlete.athleteId &&
          p.monthKey === mk &&
          p.status === "aprobado" &&
          (!p.paymentConcept || p.paymentConcept === "mensualidad")
      )
      .reduce((sum, p) => sum + p.amount, 0);

  const paidAmountCurrentMonth = approvedFor(currentMonth);
  const remainingCurrentMonth = Math.max(0, fee - paidAmountCurrentMonth);
  const hasPartialAbono = paidAmountCurrentMonth > 0 && paidAmountCurrentMonth < fee;
  const paidCurrentMonth = paidAmountCurrentMonth >= fee;
  const paidPreviousMonth = approvedFor(previousMonth) >= fee;
  const paidTwoMonthsAgo = approvedFor(twoMonthsAgo) >= fee;

  const formalizedMonth = athlete.formalizedAt
    ? athlete.formalizedAt.slice(0, 7)
    : currentMonth;

  let consecutiveUnpaidMonths = 0;
  let isSuspended = false;

  if (
    paidAmountCurrentMonth === 0 &&
    !paidCurrentMonth &&
    !paidPreviousMonth &&
    !paidTwoMonthsAgo &&
    formalizedMonth <= twoMonthsAgo
  ) {
    consecutiveUnpaidMonths = 3;
    isSuspended = true;
  } else if (
    paidAmountCurrentMonth === 0 &&
    !paidCurrentMonth &&
    !paidPreviousMonth &&
    formalizedMonth <= previousMonth
  ) {
    consecutiveUnpaidMonths = 2;
  } else if (!paidCurrentMonth) {
    consecutiveUnpaidMonths = 1;
  }

  return {
    currentMonth,
    previousMonth,
    paidCurrentMonth,
    paidPreviousMonth,
    paidAmountCurrentMonth,
    remainingCurrentMonth,
    hasPartialAbono,
    consecutiveUnpaidMonths,
    isOverdue: (!paidCurrentMonth && !hasPartialAbono) || isSuspended,
    isSuspended,
  };
}

export function syncScheduledPaymentReminders(
  state: SynergiaState,
  forceDay?: 5 | 10 | 15
): { nextState: SynergiaState; sentCount: number; reminderDay: number | null } {
  const now = new Date();
  const dayOfMonth = forceDay ?? now.getDate();
  if (dayOfMonth !== 5 && dayOfMonth !== 10 && dayOfMonth !== 15) {
    return { nextState: state, sentCount: 0, reminderDay: null };
  }

  const currentMonth = getCurrentMonthKey();
  const dayTag = `${currentMonth}-${String(dayOfMonth).padStart(2, "0")}`;
  const newNotifs: PaymentNotification[] = [];

  for (const ath of state.athletes) {
    const status = getAthletePaymentStatus(state, ath, now);
    if (!status.isOverdue) continue;

    const alreadySent = state.paymentNotifications.some(
      (n) => n.athleteId === ath.athleteId && n.dayTag === dayTag
    );
    if (alreadySent) continue;

    const message = status.isSuspended
      ? `SUSPENSIÓN DE PRÁCTICAS (${dayTag}): Acumulas 3 meses consecutivos sin pago hasta ${status.currentMonth}. Debes cancelar la totalidad de tu mora para reactivar tu asistencia.`
      : `Recordatorio de Pago (Día ${dayOfMonth} · ${currentMonth}): Tu mensualidad vence el 15 de este mes. Registra tu pago en el Módulo de Pagos para evitar mora o suspensión.`;

    newNotifs.push({
      id: createRecordId(`rem-${ath.athleteId}`),
      athleteId: ath.athleteId,
      monthKey: currentMonth,
      dayTag,
      message,
      createdAt: now.toISOString(),
      read: false,
    });
  }

  if (newNotifs.length === 0) {
    return { nextState: state, sentCount: 0, reminderDay: dayOfMonth };
  }

  const nextState: SynergiaState = {
    ...state,
    paymentNotifications: [...newNotifs, ...state.paymentNotifications],
  };
  saveSynergiaState(nextState);
  return {
    nextState,
    sentCount: newNotifs.length,
    reminderDay: dayOfMonth,
  };
}

let lastKnownServerVersion = 0;
let pendingSaveCount = 0;
let writeQueue: Promise<void> = Promise.resolve();
const stateListeners = new Set<(state: SynergiaState) => void>();

export function subscribeSynergiaState(
  listener: (state: SynergiaState) => void
): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

function notifyStateListeners(nextState: SynergiaState): void {
  stateListeners.forEach((listener) => {
    try {
      listener(nextState);
    } catch {
      // ignore listener errors
    }
  });
}

function normalizeServerState(
  serverState: Partial<SynergiaState>,
  fallback: SynergiaState
): SynergiaState {
  const serverTime =
    typeof serverState._updatedAt === "number"
      ? serverState._updatedAt
      : fallback._updatedAt;
  const serverVersion =
    typeof serverState._version === "number"
      ? serverState._version
      : fallback._version;

  return {
    ...fallback,
    ...serverState,
    _updatedAt: serverTime,
    _version: serverVersion,
    monthlyFee:
      typeof serverState.monthlyFee === "number" && serverState.monthlyFee > 0
        ? serverState.monthlyFee
        : fallback.monthlyFee,
    enrollmentFee:
      typeof serverState.enrollmentFee === "number" && serverState.enrollmentFee > 0
        ? serverState.enrollmentFee
        : fallback.enrollmentFee ?? 30,
    groupFees:
      serverState.groupFees && typeof serverState.groupFees === "object"
        ? serverState.groupFees
        : fallback.groupFees ?? {},
    allowMonthlyAbono:
      typeof serverState.allowMonthlyAbono === "boolean"
        ? serverState.allowMonthlyAbono
        : fallback.allowMonthlyAbono ?? true,
    forms:
      Array.isArray(serverState.forms) && serverState.forms.length > 0
        ? serverState.forms
        : fallback.forms,
    systemUsers: mergeSystemUsers(
      Array.isArray(serverState.systemUsers)
        ? serverState.systemUsers
        : fallback.systemUsers
    ),
    athletes: Array.isArray(serverState.athletes)
      ? serverState.athletes.map((a) => ({
          ...a,
          username: migrateUsername(a.username),
          fullName: (a.fullName || "").trim().toUpperCase(),
        }))
      : fallback.athletes,
    applications: Array.isArray(serverState.applications)
      ? serverState.applications
      : fallback.applications,
    payments: Array.isArray(serverState.payments)
      ? serverState.payments
      : fallback.payments,
    paymentNotifications: Array.isArray(serverState.paymentNotifications)
      ? serverState.paymentNotifications
      : fallback.paymentNotifications,
    materialRequests: Array.isArray(serverState.materialRequests)
      ? serverState.materialRequests
      : fallback.materialRequests,
    events: Array.isArray(serverState.events)
      ? serverState.events
      : fallback.events,
    eventNotifications: Array.isArray(serverState.eventNotifications)
      ? serverState.eventNotifications
      : fallback.eventNotifications,
    attendanceRecords: Array.isArray(serverState.attendanceRecords)
      ? serverState.attendanceRecords
      : fallback.attendanceRecords,
    auditLogs: Array.isArray(serverState.auditLogs)
      ? serverState.auditLogs
      : fallback.auditLogs,
    specialCredits: Array.isArray(serverState.specialCredits)
      ? serverState.specialCredits
      : fallback.specialCredits ?? [],
    debitExpenses: Array.isArray(serverState.debitExpenses)
      ? serverState.debitExpenses
      : fallback.debitExpenses ?? [],
    specialCharges: Array.isArray(serverState.specialCharges)
      ? serverState.specialCharges
      : fallback.specialCharges ?? [],
    zelleRequests: Array.isArray(serverState.zelleRequests)
      ? serverState.zelleRequests
      : fallback.zelleRequests ?? [],
    coachCarnets: Array.isArray(serverState.coachCarnets)
      ? serverState.coachCarnets
      : fallback.coachCarnets ?? [],
    dropRequests: Array.isArray(serverState.dropRequests)
      ? serverState.dropRequests
      : fallback.dropRequests ?? [],
    yearEndPhotos: Array.isArray(serverState.yearEndPhotos)
      ? serverState.yearEndPhotos
      : fallback.yearEndPhotos ?? [],
  };
}

function compactStateForUpload(state: SynergiaState): SynergiaState {
  const stripHeavy = (val?: string) =>
    val && val.length > 80_000 ? undefined : val;
  return {
    ...state,
    athletes: state.athletes.map((a) => ({
      ...a,
      athleteIdDocDataUrl: stripHeavy(a.athleteIdDocDataUrl),
      repIdDocDataUrl: stripHeavy(a.repIdDocDataUrl),
      photoDataUrl: a.photoDataUrl.length > 80_000 ? "" : a.photoDataUrl,
    })),
    payments: state.payments.map((p) => ({
      ...p,
      cashPhotoDataUrl: stripHeavy(p.cashPhotoDataUrl),
    })),
    events: state.events.map((ev) => ({
      ...ev,
      flyerDataUrl: stripHeavy(ev.flyerDataUrl),
    })),
  };
}

export function saveSynergiaState(state: SynergiaState): Promise<SynergiaState | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const normalizedAthletes = state.athletes.map((a) => ({
    ...a,
    fullName: (a.fullName || "").trim().toUpperCase(),
  }));
  const baseVersion =
    typeof state._version === "number" ? state._version : lastKnownServerVersion;
  const stamped: SynergiaState = {
    ...state,
    athletes: normalizedAthletes,
    _updatedAt: Date.now(),
    _version: baseVersion,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));

  pendingSaveCount += 1;
  const task = writeQueue.then(async (): Promise<SynergiaState | null> => {
    try {
      const postPayload = async (payloadState: SynergiaState) =>
        fetch("/api/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ state: payloadState, baseVersion }),
        });

      let res = await postPayload(stamped);
      if (res.status === 413) {
        res = await postPayload(compactStateForUpload(stamped));
      } else if (!res.ok) {
        res = await postPayload(stamped);
      }

      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          state?: Partial<SynergiaState>;
        };
        if (data?.state) {
          const authoritative = normalizeServerState(data.state, stamped);
          if (typeof authoritative._version === "number") {
            lastKnownServerVersion = authoritative._version;
          }
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(authoritative));
          notifyStateListeners(authoritative);
          return authoritative;
        }
      }
      return null;
    } catch {
      // ignore network error; localStorage retains optimistic copy
      return null;
    } finally {
      pendingSaveCount = Math.max(0, pendingSaveCount - 1);
    }
  });
  writeQueue = task.then(() => undefined);
  return task;
}

export async function syncSynergiaStateFromServer(
  forceFull = false
): Promise<SynergiaState> {
  const local = loadSynergiaState();
  if (typeof window === "undefined") return local;
  if (!forceFull && pendingSaveCount > 0) return local;
  try {
    const query =
      !forceFull && lastKnownServerVersion > 0
        ? `?version=${lastKnownServerVersion}`
        : "";
    const res = await fetch(`/api/state${query}`, { cache: "no-store" });
    if (!res.ok) return local;
    const data = (await res.json()) as {
      unchanged?: boolean;
      version?: number;
      state?: Partial<SynergiaState> | null;
    };
    if (data?.unchanged) {
      return local;
    }
    if (!data?.state) {
      if (
        local.athletes.length > 0 ||
        local.applications.length > 0 ||
        local.payments.length > 0
      ) {
        saveSynergiaState(local);
      }
      return local;
    }
    if (pendingSaveCount > 0) {
      return loadSynergiaState();
    }
    const merged = normalizeServerState(data.state, local);
    if (typeof merged._version === "number") {
      lastKnownServerVersion = merged._version;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    notifyStateListeners(merged);
    return merged;
  } catch {
    return local;
  }
}
