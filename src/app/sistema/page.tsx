"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  AthleteProfile,
  SynergiaState,
  SystemUser,
  appendAuditLog,
  authenticateSystemUser,
  loadSynergiaState,
  saveSynergiaState,
  subscribeSynergiaState,
  syncSynergiaStateFromServer,
} from "@/lib/synergia-store";
import { CoachDashboard } from "@/components/sistema/CoachDashboard";
import { AthletePortal } from "@/components/sistema/AthletePortal";
import { useI18n } from "@/components/I18nContext";
import { useDevice } from "@/components/DeviceContext";

const SESSION_STORAGE_KEY = "synergia_active_session_v1";
const COACH_TAB_STORAGE_KEY = "synergia_coach_active_tab";
const INACTIVITY_LIMIT_MS = 10 * 60 * 1000; // 10 minutos

type SessionMode =
  | { type: "none" }
  | { type: "coach"; user: SystemUser }
  | { type: "athlete"; athleteId: string };

interface StoredSessionPayload {
  session: SessionMode;
  lastActivity: number;
}

export default function SistemaPage() {
  const [state, setState] = useState<SynergiaState | null>(null);
  const [session, setSession] = useState<SessionMode>({ type: "none" });

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSuccess, setLoginSuccess] = useState<string | null>(null);

  // Módulo de recuperación / restauración de clave
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryDocId, setRecoveryDocId] = useState("");
  const [recoveryBirthDate, setRecoveryBirthDate] = useState("");
  const [recoveryMatchedAthleteId, setRecoveryMatchedAthleteId] = useState<string | null>(null);
  const [recoveryMatchedName, setRecoveryMatchedName] = useState("");
  const [recoveryMatchedUsername, setRecoveryMatchedUsername] = useState("");
  const [recoveryNewPass, setRecoveryNewPass] = useState("");
  const [recoveryConfirmPass, setRecoveryConfirmPass] = useState("");
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const { t } = useI18n();
  const { deviceType, isMobile } = useDevice();
  const lastActivityRef = useRef<number>(0);

  const persistSession = useCallback((nextSession: SessionMode) => {
    if (typeof window === "undefined") return;
    if (nextSession.type === "none") {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      window.sessionStorage.removeItem(COACH_TAB_STORAGE_KEY);
      return;
    }
    const now = Date.now();
    lastActivityRef.current = now;
    const payload: StoredSessionPayload = { session: nextSession, lastActivity: now };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  }, []);

  const handleLogout = useCallback(
    (inactivityReason?: string) => {
      const currentRaw =
        typeof window !== "undefined"
          ? window.localStorage.getItem(SESSION_STORAGE_KEY)
          : null;
      if (currentRaw) {
        try {
          const parsed = JSON.parse(currentRaw) as StoredSessionPayload;
          const fresh = loadSynergiaState();
          if (parsed.session?.type === "coach") {
            const logged = appendAuditLog(fresh, {
              actorUsername: parsed.session.user.username,
              actorName: parsed.session.user.fullName,
              actorRole: parsed.session.user.role,
              action: "CIERRE_SESION",
              module: "Sesión",
              detail: inactivityReason
                ? "Cierre automático de sesión por inactividad (10 min)."
                : "Cierre de sesión manual.",
            });
            saveSynergiaState(logged);
            setState(logged);
          } else if (parsed.session?.type === "athlete") {
            const athId = parsed.session.athleteId;
            const ath = fresh.athletes.find((a) => a.athleteId === athId);
            if (ath) {
              const logged = appendAuditLog(fresh, {
                actorUsername: ath.username,
                actorName: ath.fullName,
                actorRole: "Atleta (Estándar)",
                action: "CIERRE_SESION",
                module: "Sesión",
                detail: inactivityReason
                  ? "Cierre automático de sesión por inactividad (10 min)."
                  : "Cierre de sesión manual.",
              });
              saveSynergiaState(logged);
              setState(logged);
            }
          }
        } catch {
          // ignore
        }
      }
      persistSession({ type: "none" });
      setSession({ type: "none" });
      setUsername("");
      setPassword("");
      setLoginError(inactivityReason ?? null);
    },
    [persistSession]
  );

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const loadedState = loadSynergiaState();
      setState(loadedState);
      syncSynergiaStateFromServer()
        .then((syncedState) => {
          setState(syncedState);
        })
        .catch(() => {});

      try {
        const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as StoredSessionPayload;
        if (!parsed?.session || parsed.session.type === "none") {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
          return;
        }

        const now = Date.now();
        if (now - parsed.lastActivity >= INACTIVITY_LIMIT_MS) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
          window.sessionStorage.removeItem(COACH_TAB_STORAGE_KEY);
          setLoginError(
            t(
              "Tu sesión se cerró automáticamente por seguridad tras 10 minutos de inactividad.",
              "Your session was automatically closed after 10 minutes of inactivity for security."
            )
          );
          return;
        }

        if (parsed.session.type === "coach") {
          const savedUsername = parsed.session.user.username.toLowerCase();
          const validCoach = loadedState.systemUsers.find(
            (u) => u.username.toLowerCase() === savedUsername
          );
          if (validCoach) {
            const restored: SessionMode = { type: "coach", user: validCoach };
            persistSession(restored);
            setSession(restored);
            return;
          }
        } else if (parsed.session.type === "athlete") {
          const savedAthleteId = parsed.session.athleteId;
          const validAthlete = loadedState.athletes.find(
            (a) => a.athleteId === savedAthleteId
          );
          if (validAthlete) {
            const restored: SessionMode = {
              type: "athlete",
              athleteId: validAthlete.athleteId,
            };
            persistSession(restored);
            setSession(restored);
            return;
          }
        }

        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [persistSession, t]);

  // Cierre automático de sesión por inactividad (> 10 minutos)
  useEffect(() => {
    if (session.type === "none") return;

    lastActivityRef.current = Date.now();
    let lastSynced = Date.now();

    const recordActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastSynced >= 5000) {
        lastSynced = now;
        try {
          const payload: StoredSessionPayload = { session, lastActivity: now };
          window.localStorage.setItem(
            SESSION_STORAGE_KEY,
            JSON.stringify(payload)
          );
        } catch {
          // ignore storage errors
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
      "click",
    ];
    events.forEach((ev) =>
      window.addEventListener(ev, recordActivity, { passive: true })
    );

    const intervalId = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= INACTIVITY_LIMIT_MS) {
        handleLogout(
          t(
            "Tu sesión se cerró automáticamente por seguridad tras 10 minutos de inactividad.",
            "Your session was automatically closed after 10 minutes of inactivity for security."
          )
        );
      }
    }, 15000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, recordActivity));
      window.clearInterval(intervalId);
    };
  }, [session, handleLogout, t]);

  // Vinculación y sincronización en tiempo real entre múltiples usuarios y dispositivos
  useEffect(() => {
    const refreshFromServer = () => {
      syncSynergiaStateFromServer()
        .then((synced) => {
          setState((prev) => {
            if (
              prev &&
              prev._version === synced._version &&
              prev._updatedAt === synced._updatedAt
            ) {
              return prev;
            }
            return synced;
          });
        })
        .catch(() => {});
    };

    const unsubscribe = subscribeSynergiaState((authoritative) => {
      setState((prev) => {
        if (
          prev &&
          prev._version === authoritative._version &&
          prev._updatedAt === authoritative._updatedAt
        ) {
          return prev;
        }
        return authoritative;
      });
    });

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "synergia_cheer_state_v1" && e.newValue) {
        try {
          setState(loadSynergiaState());
        } catch {
          // ignore
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshFromServer();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", refreshFromServer);
    document.addEventListener("visibilitychange", handleVisibility);
    const syncTimer = window.setInterval(refreshFromServer, 2500);

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", refreshFromServer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(syncTimer);
    };
  }, [session.type]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    setLoginSuccess(null);

    const cleanUser = username.trim().replace(/^@/, "").toLowerCase();
    const cleanPass = password.trim();
    if (!cleanUser || !cleanPass) {
      setLoginError(
        t(
          "Ingresa tu usuario y contraseña.",
          "Enter your username and password."
        )
      );
      return;
    }

    const freshState = await syncSynergiaStateFromServer(true);
    setState(freshState);

    // 1. Detectar automáticamente si corresponde a Entrenador / Administrador
    const authenticatedSystemUser = authenticateSystemUser(
      freshState,
      cleanUser,
      cleanPass
    );
    if (authenticatedSystemUser) {
      const loggedState = appendAuditLog(freshState, {
        actorUsername: authenticatedSystemUser.username,
        actorName: authenticatedSystemUser.fullName,
        actorRole: authenticatedSystemUser.role,
        action: "INGRESO",
        module: "Acceso al Sistema",
        detail: `Inicio de sesión exitoso (${authenticatedSystemUser.role}).`,
      });
      saveSynergiaState(loggedState);
      setState(loggedState);

      const nextSession: SessionMode = {
        type: "coach",
        user: authenticatedSystemUser,
      };
      persistSession(nextSession);
      setSession(nextSession);
      return;
    }

    // 2. Detectar automáticamente si corresponde a un Atleta formalizado
    const foundAthlete = freshState.athletes.find((a) => {
      const u = (a.username || "").trim().toLowerCase();
      const id = (a.athleteId || "").trim().toLowerCase();
      const doc = (a.documentId || "").trim().toLowerCase();
      const pass = (a.password || "123456").trim();
      return (u === cleanUser || id === cleanUser || (doc && doc === cleanUser)) && pass === cleanPass;
    });
    if (foundAthlete) {
      const loggedState = appendAuditLog(freshState, {
        actorUsername: foundAthlete.username,
        actorName: foundAthlete.fullName,
        actorRole: "Atleta (Estándar)",
        action: "INGRESO",
        module: "Portal del Atleta",
        detail: `Inicio de sesión exitoso del atleta ${foundAthlete.athleteId}.`,
      });
      saveSynergiaState(loggedState);
      setState(loggedState);

      const nextSession: SessionMode = {
        type: "athlete",
        athleteId: foundAthlete.athleteId,
      };
      persistSession(nextSession);
      setSession(nextSession);
      return;
    }

    setLoginError(
      t(
        "Usuario o contraseña incorrectos. Verifica tus credenciales de acceso.",
        "Invalid username or password. Please verify your access credentials."
      )
    );
  }

  function resetRecoveryState() {
    setRecoveryDocId("");
    setRecoveryBirthDate("");
    setRecoveryMatchedAthleteId(null);
    setRecoveryMatchedName("");
    setRecoveryMatchedUsername("");
    setRecoveryNewPass("");
    setRecoveryConfirmPass("");
    setRecoveryError(null);
  }

  async function handleVerifyRecovery(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRecoveryError(null);

    const rawDoc = recoveryDocId.trim();
    const cleanBirth = recoveryBirthDate.trim();
    if (!rawDoc || !cleanBirth) {
      setRecoveryError(
        t(
          "Ingresa la cédula del atleta o representante y la fecha de nacimiento del atleta.",
          "Enter the athlete or guardian ID and the athlete's birth date."
        )
      );
      return;
    }

    const norm = (val?: string) => (val ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const normDigits = (val?: string) => norm(val).replace(/^[VEJG]/, "");
    const inputNorm = norm(rawDoc);
    const inputDigits = normDigits(rawDoc);

    const docMatches = (stored?: string) => {
      if (!stored) return false;
      const sNorm = norm(stored);
      if (!sNorm) return false;
      if (sNorm === inputNorm) return true;
      return inputDigits.length >= 5 && normDigits(stored) === inputDigits;
    };

    const freshState = await syncSynergiaStateFromServer();
    setState(freshState);

    const matched = freshState.athletes.find(
      (a) =>
        a.birthDate.trim() === cleanBirth &&
        (docMatches(a.documentId) || docMatches(a.repDocumentId))
    );

    if (!matched) {
      setRecoveryError(
        t(
          "No se encontró ningún atleta con esa cédula y fecha de nacimiento. Verifica los datos e intenta nuevamente.",
          "No athlete found matching that ID and birth date. Please check your details and try again."
        )
      );
      return;
    }

    setRecoveryMatchedAthleteId(matched.athleteId);
    setRecoveryMatchedName(matched.fullName);
    setRecoveryMatchedUsername(matched.username);
  }

  async function handleConfirmPasswordReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRecoveryError(null);

    if (!recoveryMatchedAthleteId) return;

    const p1 = recoveryNewPass.trim();
    const p2 = recoveryConfirmPass.trim();
    if (p1.length < 6) {
      setRecoveryError(
        t(
          "La nueva contraseña debe tener al menos 6 caracteres.",
          "New password must be at least 6 characters long."
        )
      );
      return;
    }
    if (p1 !== p2) {
      setRecoveryError(
        t("Las contraseñas no coinciden.", "Passwords do not match.")
      );
      return;
    }

    const freshState = await syncSynergiaStateFromServer();
    const target = freshState.athletes.find(
      (a) => a.athleteId === recoveryMatchedAthleteId
    );
    if (!target) {
      setRecoveryError(
        t(
          "No se pudo localizar el atleta. Intenta nuevamente.",
          "Could not locate athlete. Please try again."
        )
      );
      return;
    }

    const updatedState: SynergiaState = {
      ...freshState,
      athletes: freshState.athletes.map((a) =>
        a.athleteId === target.athleteId
          ? { ...a, password: p1, mustChangePassword: false }
          : a
      ),
    };
    const loggedState = appendAuditLog(updatedState, {
      actorUsername: target.username,
      actorName: target.fullName,
      actorRole: "Atleta (Estándar)",
      action: "MODIFICACION",
      module: "Recuperación de Clave",
      detail: `Restauración de contraseña realizada mediante verificación de cédula y fecha de nacimiento (${target.athleteId}).`,
    });
    saveSynergiaState(loggedState);
    setState(loggedState);

    setUsername(target.username);
    setPassword("");
    setLoginError(null);
    setLoginSuccess(
      t(
        `Contraseña restaurada exitosamente para ${target.fullName} (usuario: ${target.username}). Ya puedes iniciar sesión.`,
        `Password successfully reset for ${target.fullName} (username: ${target.username}). You can now sign in.`
      )
    );
    setRecoveryOpen(false);
    resetRecoveryState();
  }

  function handleUpdateAthlete(updated: AthleteProfile) {
    if (!state) return;
    const baseState: SynergiaState = {
      ...state,
      athletes: state.athletes.map((a) =>
        a.athleteId === updated.athleteId ? updated : a
      ),
    };
    const nextState = appendAuditLog(baseState, {
      actorUsername: updated.username,
      actorName: updated.fullName,
      actorRole: "Atleta (Estándar)",
      action: "MODIFICACION",
      module: "Perfil del Atleta",
      detail: `Actualización de datos/foto del perfil (${updated.athleteId}).`,
    });
    saveSynergiaState(nextState);
    setState(nextState);
  }

  if (!state) {
    return (
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center text-slate-400 text-sm px-4 text-center">
          {t(
            "Cargando sistema SYNERGIA ALL STARS...",
            "Loading SYNERGIA ALL STARS system..."
          )}
        </main>
        <Footer />
      </div>
    );
  }

  const activeAthlete =
    session.type === "athlete"
      ? state.athletes.find((a) => a.athleteId === session.athleteId) ?? null
      : null;

  const deviceLabel =
    deviceType === "mobile"
      ? t("Celular", "Mobile")
      : deviceType === "tablet"
      ? t("Tablet", "Tablet")
      : t("Computadora", "Desktop");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="flex-1">
        {session.type === "coach" ? (
          <CoachDashboard
            state={state}
            onStateChange={setState}
            onLogout={() => handleLogout()}
            currentUser={
              state.systemUsers.find(
                (u) =>
                  u.username.toLowerCase() === session.user.username.toLowerCase()
              ) ?? session.user
            }
          />
        ) : session.type === "athlete" && activeAthlete ? (
          <AthletePortal
            athlete={activeAthlete}
            state={state}
            onStateChange={setState}
            onUpdateAthlete={handleUpdateAthlete}
            onLogout={() => handleLogout()}
          />
        ) : (
          <div
            className={`flex items-center justify-center px-4 sm:px-6 lg:px-8 ${
              isMobile ? "py-10" : "py-16"
            }`}
          >
            <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0D1322] p-6 sm:p-8 shadow-2xl">
              <div className="text-center">
                <h1 className="sr-only">SYNERGIA ALL STARS</h1>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/synergia-logo.svg"
                  alt="SYNERGIA ALL STARS"
                  className="mx-auto h-16 sm:h-20 w-auto object-contain"
                />
                <p className="mt-2.5 text-sm text-slate-400">
                  {t(
                    "Sistema de Gestión · Escuela Exclusiva de Porrismo",
                    "Management System · Exclusive Cheerleading Academy"
                  )}
                </p>
                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {t("Vista adaptada para", "View adapted for")}: {deviceLabel}
                </div>
              </div>

              {!recoveryOpen ? (
                <form onSubmit={handleLogin} className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="username"
                      className="block text-sm font-semibold text-slate-200"
                    >
                      {t("Usuario", "Username")}
                    </label>
                    <input
                      id="username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t("Ingresa tu usuario", "Enter your username")}
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="password"
                        className="block text-sm font-semibold text-slate-200"
                      >
                        {t("Contraseña", "Password")}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryOpen(true);
                          setLoginError(null);
                          setLoginSuccess(null);
                          resetRecoveryState();
                        }}
                        className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
                      >
                        {t("¿Olvidaste tu clave?", "Forgot password?")}
                      </button>
                    </div>
                    <input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  {loginSuccess && (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                      {loginSuccess}
                    </div>
                  )}

                  {loginError && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                      {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 transition-all cursor-pointer"
                  >
                    {t("Ingresar al Sistema", "Sign In")}
                  </button>
                </form>
              ) : (
                <div className="mt-6 space-y-5">
                  <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/10 p-4">
                    <p className="text-sm font-bold text-cyan-200">
                      {t("Restaurar Contraseña", "Reset Password")}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      {!recoveryMatchedAthleteId
                        ? t(
                            "Ingresa la cédula del atleta o del representante, seguida de la fecha de nacimiento del atleta para verificar tu identidad.",
                            "Enter the athlete or guardian ID followed by the athlete's birth date to verify your identity."
                          )
                        : t(
                            "Identidad verificada. Crea tu nueva contraseña de acceso.",
                            "Identity verified. Create your new access password."
                          )}
                    </p>
                  </div>

                  {!recoveryMatchedAthleteId ? (
                    <form onSubmit={handleVerifyRecovery} className="space-y-4">
                      <div>
                        <label
                          htmlFor="recoveryDocId"
                          className="block text-sm font-semibold text-slate-200"
                        >
                          {t(
                            "Cédula del atleta o representante *",
                            "Athlete or guardian ID *"
                          )}
                        </label>
                        <input
                          id="recoveryDocId"
                          type="text"
                          required
                          value={recoveryDocId}
                          onChange={(e) => setRecoveryDocId(e.target.value)}
                          placeholder={t("Ej. V-25123456", "e.g. V-25123456")}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="recoveryBirthDate"
                          className="block text-sm font-semibold text-slate-200"
                        >
                          {t(
                            "Fecha de nacimiento del atleta *",
                            "Athlete's birth date *"
                          )}
                        </label>
                        <input
                          id="recoveryBirthDate"
                          type="date"
                          required
                          value={recoveryBirthDate}
                          onChange={(e) => setRecoveryBirthDate(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                        />
                      </div>

                      {recoveryError && (
                        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                          {recoveryError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full rounded-xl bg-cyan-400 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300 transition-all cursor-pointer"
                      >
                        {t("Verificar Datos", "Verify Details")}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmPasswordReset} className="space-y-4">
                      <div className="rounded-xl border border-white/10 bg-[#070B14] px-4 py-3 text-xs text-slate-300 space-y-1">
                        <p>
                          <span className="text-slate-400">{t("Atleta", "Athlete")}:</span>{" "}
                          <strong className="text-white">{recoveryMatchedName}</strong>
                        </p>
                        <p>
                          <span className="text-slate-400">{t("Usuario", "Username")}:</span>{" "}
                          <strong className="font-mono text-emerald-300">
                            {recoveryMatchedUsername}
                          </strong>
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="recoveryNewPass"
                          className="block text-sm font-semibold text-slate-200"
                        >
                          {t("Nueva contraseña *", "New password *")}
                        </label>
                        <input
                          id="recoveryNewPass"
                          type="password"
                          required
                          minLength={6}
                          value={recoveryNewPass}
                          onChange={(e) => setRecoveryNewPass(e.target.value)}
                          placeholder={t("Mínimo 6 caracteres", "Minimum 6 characters")}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="recoveryConfirmPass"
                          className="block text-sm font-semibold text-slate-200"
                        >
                          {t("Confirmar nueva contraseña *", "Confirm new password *")}
                        </label>
                        <input
                          id="recoveryConfirmPass"
                          type="password"
                          required
                          minLength={6}
                          value={recoveryConfirmPass}
                          onChange={(e) => setRecoveryConfirmPass(e.target.value)}
                          placeholder={t("Repite tu nueva contraseña", "Repeat new password")}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#070B14] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>

                      {recoveryError && (
                        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                          {recoveryError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 transition-all cursor-pointer"
                      >
                        {t("Restaurar Contraseña", "Reset Password")}
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryOpen(false);
                      resetRecoveryState();
                    }}
                    className="w-full rounded-xl border border-white/15 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
                  >
                    {t("← Volver al inicio de sesión", "← Back to sign in")}
                  </button>
                </div>
              )}

              <div className="mt-6 border-t border-white/10 pt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <Link href="/" className="hover:text-white transition-colors">
                  {t("← Volver al inicio", "← Back to home")}
                </Link>
                <Link
                  href="/inscripcion"
                  className="text-amber-300 hover:text-amber-200 transition-colors"
                >
                  {t("¿Eres aspirante? INSCRIBETE", "New applicant? REGISTER")}
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
