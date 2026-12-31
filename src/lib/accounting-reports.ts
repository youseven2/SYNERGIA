"use client";

import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import {
  AccountingCreditEntry,
  AccountingDebitEntry,
  AthletePayment,
  AthleteProfile,
  CHEER_CATEGORIES,
  SynergiaState,
  getGroupFees,
} from "./synergia-store";
import { drawSynergiaFooter, drawSynergiaLetterhead } from "./pdf-report";

export type ReportPeriodMode = "month" | "year";

export interface ReportScope {
  mode: ReportPeriodMode;
  monthKey: string; // YYYY-MM
  year: string; // YYYY
  groupFilter?: string; // "TODAS" o nombre exacto del grupo
}

export interface AthleteGroupAuditRow {
  athleteId: string;
  fullName: string;
  documentId: string;
  category: string;
  monthlyFee: number;
  activeMonths: number;
  paidMonthsCount: number;
  missingMonthsCount: number;
  expectedAmount: number;
  paidAmount: number;
  pendingApprovalAmount: number;
  missingAmount: number;
  statusLabel: "Solvente" | "Abono Parcial" | "Pendiente";
  monthlyPaidMap: Record<string, number>; // "01".."12" -> amount
}

export interface GroupAuditSummary {
  category: string;
  monthlyFee: number;
  athletesCount: number;
  solventCount: number;
  partialCount: number;
  pendingCount: number;
  expectedAmount: number;
  paidAmount: number;
  pendingApprovalAmount: number;
  missingAmount: number;
  collectionRate: number;
  athletes: AthleteGroupAuditRow[];
}

export interface ReconciliationSummary {
  periodLabel: string;
  groups: GroupAuditSummary[];
  totalAthletes: number;
  totalExpected: number;
  totalPaid: number;
  totalPendingApproval: number;
  totalMissing: number;
  collectionRate: number;
}

const MONTH_SHORT_LABELS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function matchesPeriod(monthKey: string, scope: ReportScope): boolean {
  if (scope.mode === "month") {
    return monthKey === scope.monthKey;
  }
  return monthKey.startsWith(`${scope.year}-`);
}

export function getPeriodLabel(scope: ReportScope): string {
  return scope.mode === "month"
    ? `Mes ${scope.monthKey}`
    : `Año Completo ${scope.year}`;
}

function getActiveMonthSetForYear(
  athlete: AthleteProfile,
  year: string,
  paymentsInYear: AthletePayment[]
): Set<string> {
  const active = new Set<string>();
  const yearNum = Number(year);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const joinRaw = (athlete.clubJoinDate || athlete.formalizedAt || "").slice(0, 7);
  let startMonth = 1;
  if (/^\d{4}-\d{2}$/.test(joinRaw)) {
    const joinYear = Number(joinRaw.slice(0, 4));
    const joinMonth = Number(joinRaw.slice(5, 7));
    if (joinYear > yearNum) {
      startMonth = 13;
    } else if (joinYear === yearNum) {
      startMonth = Math.max(1, Math.min(12, joinMonth));
    }
  }

  let endMonth = 12;
  if (yearNum > currentYear) {
    endMonth = 0;
  } else if (yearNum === currentYear) {
    endMonth = currentMonth;
  }

  for (let m = startMonth; m <= endMonth; m++) {
    active.add(String(m).padStart(2, "0"));
  }
  // Si ya existen pagos registrados en otros meses de ese año, incluirlos en el cálculo
  for (const p of paymentsInYear) {
    if (p.monthKey.startsWith(`${year}-`)) {
      active.add(p.monthKey.slice(5, 7));
    }
  }
  return active;
}

export function computeGroupReconciliation(
  state: SynergiaState,
  scope: ReportScope
): ReconciliationSummary {
  const allCategories = Array.from(
    new Set([
      ...CHEER_CATEGORIES,
      ...state.athletes.map((a) => a.category).filter(Boolean),
    ])
  );

  const targetCategories =
    scope.groupFilter && scope.groupFilter !== "TODAS"
      ? allCategories.filter((c) => c === scope.groupFilter)
      : allCategories;

  const groups: GroupAuditSummary[] = [];

  for (const category of targetCategories) {
    const groupAthletes = state.athletes
      .filter((a) => a.category === category)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    if (groupAthletes.length === 0 && (!scope.groupFilter || scope.groupFilter === "TODAS")) {
      continue;
    }

    const monthlyFee = getGroupFees(state, category).monthlyFee;
    const rows: AthleteGroupAuditRow[] = groupAthletes.map((ath) => {
      const athPayments = state.payments.filter(
        (p) =>
          p.athleteId === ath.athleteId &&
          matchesPeriod(p.monthKey, scope)
      );
      const approved = athPayments.filter((p) => p.status === "aprobado");
      const pending = athPayments.filter((p) => p.status === "pendiente");

      const monthlyPaidMap: Record<string, number> = {};
      for (let m = 1; m <= 12; m++) {
        monthlyPaidMap[String(m).padStart(2, "0")] = 0;
      }
      for (const p of approved) {
        const mm = p.monthKey.slice(5, 7);
        if (monthlyPaidMap[mm] !== undefined) {
          monthlyPaidMap[mm] += p.amount;
        }
      }

      let activeMonths = 1;
      let paidMonthsCount = 0;
      if (scope.mode === "month") {
        const mm = scope.monthKey.slice(5, 7);
        paidMonthsCount = (monthlyPaidMap[mm] ?? 0) >= monthlyFee ? 1 : 0;
      } else {
        const activeSet = getActiveMonthSetForYear(ath, scope.year, athPayments);
        activeMonths = activeSet.size;
        for (const mm of activeSet) {
          if ((monthlyPaidMap[mm] ?? 0) >= monthlyFee) {
            paidMonthsCount++;
          }
        }
      }

      const expectedAmount = activeMonths * monthlyFee;
      const paidAmount = approved.reduce((s, p) => s + p.amount, 0);
      const pendingApprovalAmount = pending.reduce((s, p) => s + p.amount, 0);
      const missingAmount = Math.max(0, expectedAmount - paidAmount);
      const missingMonthsCount = Math.max(0, activeMonths - paidMonthsCount);

      let statusLabel: AthleteGroupAuditRow["statusLabel"] = "Pendiente";
      if (expectedAmount === 0 || missingAmount <= 0.01) {
        statusLabel = "Solvente";
      } else if (paidAmount > 0) {
        statusLabel = "Abono Parcial";
      }

      return {
        athleteId: ath.athleteId,
        fullName: ath.fullName,
        documentId: ath.documentId,
        category,
        monthlyFee,
        activeMonths,
        paidMonthsCount,
        missingMonthsCount,
        expectedAmount,
        paidAmount,
        pendingApprovalAmount,
        missingAmount,
        statusLabel,
        monthlyPaidMap,
      };
    });

    const expectedAmount = rows.reduce((s, r) => s + r.expectedAmount, 0);
    const paidAmount = rows.reduce((s, r) => s + r.paidAmount, 0);
    const pendingApprovalAmount = rows.reduce(
      (s, r) => s + r.pendingApprovalAmount,
      0
    );
    const missingAmount = rows.reduce((s, r) => s + r.missingAmount, 0);

    groups.push({
      category,
      monthlyFee,
      athletesCount: rows.length,
      solventCount: rows.filter((r) => r.statusLabel === "Solvente").length,
      partialCount: rows.filter((r) => r.statusLabel === "Abono Parcial").length,
      pendingCount: rows.filter((r) => r.statusLabel === "Pendiente").length,
      expectedAmount,
      paidAmount,
      pendingApprovalAmount,
      missingAmount,
      collectionRate:
        expectedAmount > 0 ? Math.min(100, (paidAmount / expectedAmount) * 100) : 100,
      athletes: rows,
    });
  }

  const totalAthletes = groups.reduce((s, g) => s + g.athletesCount, 0);
  const totalExpected = groups.reduce((s, g) => s + g.expectedAmount, 0);
  const totalPaid = groups.reduce((s, g) => s + g.paidAmount, 0);
  const totalPendingApproval = groups.reduce(
    (s, g) => s + g.pendingApprovalAmount,
    0
  );
  const totalMissing = groups.reduce((s, g) => s + g.missingAmount, 0);

  return {
    periodLabel: getPeriodLabel(scope),
    groups,
    totalAthletes,
    totalExpected,
    totalPaid,
    totalPendingApproval,
    totalMissing,
    collectionRate:
      totalExpected > 0 ? Math.min(100, (totalPaid / totalExpected) * 100) : 100,
  };
}

function getScopedAccountingData(state: SynergiaState, scope: ReportScope) {
  const payments = state.payments.filter((p) => matchesPeriod(p.monthKey, scope));
  const approvedPayments = payments.filter((p) => p.status === "aprobado");
  const pendingPayments = payments.filter((p) => p.status === "pendiente");
  const rejectedPayments = payments.filter((p) => p.status === "rechazado");
  const specialCredits: AccountingCreditEntry[] = (
    state.specialCredits ?? []
  ).filter((c) => matchesPeriod(c.monthKey, scope));
  const debitExpenses: AccountingDebitEntry[] = (
    state.debitExpenses ?? []
  ).filter((d) => matchesPeriod(d.monthKey, scope));

  return {
    payments,
    approvedPayments,
    pendingPayments,
    rejectedPayments,
    specialCredits,
    debitExpenses,
  };
}

function methodLabel(method: string): string {
  const map: Record<string, string> = {
    pago_movil: "Pago Móvil",
    efectivo: "Efectivo",
    zelle: "Zelle",
    binance: "Binance",
    transferencia: "Transferencia",
  };
  return map[method] || method.toUpperCase();
}

export function generateFullAccountingPdf(
  state: SynergiaState,
  scope: ReportScope
): void {
  const doc = new jsPDF();
  const periodLabel = getPeriodLabel(scope);
  drawSynergiaLetterhead(
    doc,
    `Auditoría Interna · Contabilidad Completa (${periodLabel})`
  );

  const {
    approvedPayments,
    pendingPayments,
    rejectedPayments,
    specialCredits,
    debitExpenses,
  } = getScopedAccountingData(state, scope);

  const totalApproved = approvedPayments.reduce((s, p) => s + p.amount, 0);
  const totalPending = pendingPayments.reduce((s, p) => s + p.amount, 0);
  const totalRejected = rejectedPayments.reduce((s, p) => s + p.amount, 0);
  const totalSpecial = specialCredits.reduce((s, c) => s + c.amount, 0);
  const totalCredits = totalApproved + totalSpecial;
  const totalDebits = debitExpenses.reduce((s, d) => s + d.amount, 0);
  const netBalance = totalCredits - totalDebits;

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.text(`CONTABILIDAD COMPLETA Y AUDITORÍA (${periodLabel.toUpperCase()})`, 105, 52, {
    align: "center",
  });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(35, 54.5, 175, 54.5);

  // Tarjeta resumen ejecutivo
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 58, 182, 30, 2.5, 2.5, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(14, 58, 2.5, 30, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Pagos Aprobados (${approvedPayments.length}): $${totalApproved.toFixed(2)}   |   Ingresos Especiales (${specialCredits.length}): $${totalSpecial.toFixed(2)}`,
    20,
    64.5
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.3);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Pagos Por Verificar (${pendingPayments.length}): $${totalPending.toFixed(2)}   |   Rechazados (${rejectedPayments.length}): $${totalRejected.toFixed(2)}`,
    20,
    70.5
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(5, 150, 105);
  doc.text(`Total Créditos: +$${totalCredits.toFixed(2)}`, 20, 77.5);
  doc.setTextColor(225, 29, 72);
  doc.text(`Total Débitos: -$${totalDebits.toFixed(2)}`, 82, 77.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Balance Neto: ${netBalance >= 0 ? "+" : "-"}$${Math.abs(netBalance).toFixed(2)}`,
    142,
    77.5
  );

  // Totales por método de pago
  const byMethod = new Map<string, number>();
  for (const p of approvedPayments) {
    byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
  }
  const methodSummary = Array.from(byMethod.entries())
    .map(([m, amt]) => `${methodLabel(m)}: $${amt.toFixed(2)}`)
    .join("  ·  ");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Desglose Aprobado por Método: ${methodSummary || "Sin pagos aprobados"}`,
    20,
    84,
    { maxWidth: 170 }
  );

  interface LedgerRow {
    sortDate: string;
    dateLabel: string;
    typeLabel: string;
    refLabel: string;
    conceptLabel: string;
    credit: number;
    debit: number;
  }

  const rows: LedgerRow[] = [
    ...approvedPayments.map((p) => ({
      sortDate: p.reviewedAt || p.createdAt,
      dateLabel: (p.reviewedAt || p.createdAt).slice(0, 10),
      typeLabel: `CRÉD. ${methodLabel(p.method)}`,
      refLabel: p.reference ? `${p.reference}` : p.monthKey,
      conceptLabel: `${p.athleteName} (${p.monthKey})${p.paymentConceptLabel ? ` · ${p.paymentConceptLabel}` : ""}`,
      credit: p.amount,
      debit: 0,
    })),
    ...specialCredits.map((c) => ({
      sortDate: c.date || c.createdAt,
      dateLabel: (c.date || c.createdAt).slice(0, 10),
      typeLabel: `CRÉD. ${c.source}`,
      refLabel: c.monthKey,
      conceptLabel: c.concept,
      credit: c.amount,
      debit: 0,
    })),
    ...debitExpenses.map((d) => ({
      sortDate: d.date || d.createdAt,
      dateLabel: (d.date || d.createdAt).slice(0, 10),
      typeLabel: `DÉB. ${d.category}`,
      refLabel: d.documentNumber || d.monthKey,
      conceptLabel: `${d.concept} (${d.beneficiary})`,
      credit: 0,
      debit: d.amount,
    })),
  ].sort((a, b) => a.sortDate.localeCompare(b.sortDate));

  const drawTableHeader = (startY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(14, startY - 5, 182, 7.5, 1.5, 1.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("Fecha", 16, startY);
    doc.text("Tipo / Método", 36, startY);
    doc.text("Ref / Mes", 69, startY);
    doc.text("Concepto / Atleta", 93, startY);
    doc.text("Crédito", 153, startY, { align: "right" });
    doc.text("Débito", 174, startY, { align: "right" });
    doc.text("Saldo", 194, startY, { align: "right" });
  };

  let y = 96;
  drawTableHeader(y);
  y += 6.5;

  let runningBalance = 0;
  if (rows.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.text("No hay movimientos registrados para el período seleccionado.", 105, y + 6, {
      align: "center",
    });
  } else {
    rows.forEach((row, idx) => {
      if (y > 240) {
        drawSynergiaFooter(doc);
        doc.addPage();
        drawSynergiaLetterhead(
          doc,
          `Auditoría Interna · Contabilidad Completa (${periodLabel})`
        );
        y = 54;
        drawTableHeader(y);
        y += 6.5;
      }

      runningBalance += row.credit - row.debit;
      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y - 4, 182, 6, "F");
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      doc.text(row.dateLabel, 16, y);
      doc.text(row.typeLabel.slice(0, 19), 36, y);
      doc.text(row.refLabel.slice(0, 13), 69, y);
      doc.text(row.conceptLabel.slice(0, 32), 93, y);

      if (row.credit > 0) {
        doc.setTextColor(5, 150, 105);
        doc.text(`+$${row.credit.toFixed(2)}`, 153, y, { align: "right" });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text("-", 153, y, { align: "right" });
      }

      if (row.debit > 0) {
        doc.setTextColor(225, 29, 72);
        doc.text(`-$${row.debit.toFixed(2)}`, 174, y, { align: "right" });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text("-", 174, y, { align: "right" });
      }

      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${runningBalance >= 0 ? "" : "-"}$${Math.abs(runningBalance).toFixed(2)}`,
        194,
        y,
        { align: "right" }
      );
      y += 6;
    });
  }

  drawSynergiaFooter(doc);
  const fileSuffix = scope.mode === "month" ? scope.monthKey : `Anual_${scope.year}`;
  doc.save(`SYNERGIA_Contabilidad_Completa_${fileSuffix}.pdf`);
}

export function generateFullAccountingExcel(
  state: SynergiaState,
  scope: ReportScope
): void {
  const periodLabel = getPeriodLabel(scope);
  const {
    payments,
    approvedPayments,
    pendingPayments,
    rejectedPayments,
    specialCredits,
    debitExpenses,
  } = getScopedAccountingData(state, scope);

  const totalApproved = approvedPayments.reduce((s, p) => s + p.amount, 0);
  const totalPending = pendingPayments.reduce((s, p) => s + p.amount, 0);
  const totalRejected = rejectedPayments.reduce((s, p) => s + p.amount, 0);
  const totalSpecial = specialCredits.reduce((s, c) => s + c.amount, 0);
  const totalCredits = totalApproved + totalSpecial;
  const totalDebits = debitExpenses.reduce((s, d) => s + d.amount, 0);
  const netBalance = totalCredits - totalDebits;

  const reconciliation = computeGroupReconciliation(state, scope);

  const wb = XLSX.utils.book_new();

  // Hoja 1: Resumen Auditoría
  const summaryRows = [
    ["SYNERGIA ALL STARS - AUDITORÍA INTERNA Y CONTABILIDAD COMPLETA"],
    ["Período", periodLabel],
    ["Fecha de Emisión", new Date().toLocaleString("es-ES")],
    [],
    ["CONCEPTO", "CANTIDAD", "MONTO ($)"],
    ["Pagos de Atletas Aprobados", approvedPayments.length, Number(totalApproved.toFixed(2))],
    ["Pagos de Atletas Pendientes por Verificar", pendingPayments.length, Number(totalPending.toFixed(2))],
    ["Pagos de Atletas Rechazados", rejectedPayments.length, Number(totalRejected.toFixed(2))],
    ["Ingresos Especiales (Créditos)", specialCredits.length, Number(totalSpecial.toFixed(2))],
    ["TOTAL CRÉDITOS APROBADOS", approvedPayments.length + specialCredits.length, Number(totalCredits.toFixed(2))],
    ["TOTAL DÉBITOS / GASTOS", debitExpenses.length, Number(totalDebits.toFixed(2))],
    ["BALANCE NETO EN LIBRO", "", Number(netBalance.toFixed(2))],
    [],
    ["CONCILIACIÓN DE ATLETAS", "ATLETAS", "MONTO ($)"],
    ["Total Esperado por Grupos", reconciliation.totalAthletes, Number(reconciliation.totalExpected.toFixed(2))],
    ["Total Realizado / Cobrado", "", Number(reconciliation.totalPaid.toFixed(2))],
    ["Total Faltante por Cobrar", "", Number(reconciliation.totalMissing.toFixed(2))],
    ["Porcentaje de Recaudación (%)", "", Number(reconciliation.collectionRate.toFixed(2))],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 42 }, { wch: 16 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumen Auditoria");

  // Hoja 2: Pagos de Atletas
  const athleteById = new Map(state.athletes.map((a) => [a.athleteId, a]));
  const paymentRows = payments
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((p) => {
      const ath = athleteById.get(p.athleteId);
      return {
        Fecha: p.createdAt.slice(0, 10),
        MesContable: p.monthKey,
        CodigoAtleta: p.athleteId,
        Atleta: p.athleteName,
        Grupo: ath?.category ?? "Sin grupo",
        Concepto: p.paymentConceptLabel || p.paymentConcept || "Mensualidad",
        Metodo: methodLabel(p.method),
        Referencia: p.reference || "",
        Banco: p.bank || "",
        MontoUSD: Number(p.amount.toFixed(2)),
        Estado: p.status.toUpperCase(),
        RevisadoPor: p.reviewedBy || "",
        FechaRevision: p.reviewedAt ? p.reviewedAt.slice(0, 10) : "",
        Notas: p.notes || "",
      };
    });
  const wsPayments = XLSX.utils.json_to_sheet(
    paymentRows.length > 0
      ? paymentRows
      : [{ Mensaje: "Sin pagos registrados en el período" }]
  );
  wsPayments["!cols"] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 28 },
    { wch: 36 },
    { wch: 22 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPayments, "Pagos Atletas");

  // Hoja 3: Ingresos Especiales
  const creditRows = specialCredits.map((c) => ({
    Fecha: (c.date || c.createdAt).slice(0, 10),
    MesContable: c.monthKey,
    Fuente: c.source,
    Concepto: c.concept,
    MontoUSD: Number(c.amount.toFixed(2)),
    RegistradoPor: c.recordedBy,
    Notas: c.notes || "",
  }));
  const wsCredits = XLSX.utils.json_to_sheet(
    creditRows.length > 0
      ? creditRows
      : [{ Mensaje: "Sin ingresos especiales en el período" }]
  );
  wsCredits["!cols"] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 34 },
    { wch: 12 },
    { wch: 16 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCredits, "Ingresos Especiales");

  // Hoja 4: Débitos / Gastos
  const debitRows = debitExpenses.map((d) => ({
    Fecha: (d.date || d.createdAt).slice(0, 10),
    MesContable: d.monthKey,
    Categoria: d.category,
    Documento: d.documentNumber || "",
    Concepto: d.concept,
    Beneficiario: d.beneficiary,
    MontoUSD: Number(d.amount.toFixed(2)),
    RegistradoPor: d.recordedBy,
    Notas: d.notes || "",
  }));
  const wsDebits = XLSX.utils.json_to_sheet(
    debitRows.length > 0
      ? debitRows
      : [{ Mensaje: "Sin egresos o gastos en el período" }]
  );
  wsDebits["!cols"] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 32 },
    { wch: 24 },
    { wch: 12 },
    { wch: 16 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDebits, "Egresos y Gastos");

  // Hoja 5: Resumen Mensual del Año
  const targetYear = scope.mode === "month" ? scope.monthKey.slice(0, 4) : scope.year;
  const monthlyRows = MONTH_SHORT_LABELS.map((label, idx) => {
    const mk = `${targetYear}-${String(idx + 1).padStart(2, "0")}`;
    const mApproved = state.payments
      .filter((p) => p.monthKey === mk && p.status === "aprobado")
      .reduce((s, p) => s + p.amount, 0);
    const mPending = state.payments
      .filter((p) => p.monthKey === mk && p.status === "pendiente")
      .reduce((s, p) => s + p.amount, 0);
    const mCredits = (state.specialCredits ?? [])
      .filter((c) => c.monthKey === mk)
      .reduce((s, c) => s + c.amount, 0);
    const mDebits = (state.debitExpenses ?? [])
      .filter((d) => d.monthKey === mk)
      .reduce((s, d) => s + d.amount, 0);
    const totalCred = mApproved + mCredits;
    return {
      Mes: `${label} ${targetYear}`,
      ClaveMes: mk,
      PagosAprobadosUSD: Number(mApproved.toFixed(2)),
      PagosPendientesUSD: Number(mPending.toFixed(2)),
      IngresosEspecialesUSD: Number(mCredits.toFixed(2)),
      TotalCreditosUSD: Number(totalCred.toFixed(2)),
      TotalDebitosUSD: Number(mDebits.toFixed(2)),
      BalanceNetoUSD: Number((totalCred - mDebits).toFixed(2)),
    };
  });
  const wsMonthly = XLSX.utils.json_to_sheet(monthlyRows);
  wsMonthly["!cols"] = [
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMonthly, `Resumen ${targetYear}`);

  const fileSuffix = scope.mode === "month" ? scope.monthKey : `Anual_${scope.year}`;
  XLSX.writeFile(wb, `SYNERGIA_Contabilidad_Completa_${fileSuffix}.xlsx`);
}

export function generateGroupPaymentsPdf(
  state: SynergiaState,
  scope: ReportScope
): void {
  const reconciliation = computeGroupReconciliation(state, scope);
  const doc = new jsPDF();
  drawSynergiaLetterhead(
    doc,
    `Conciliación de Pagos por Grupos (${reconciliation.periodLabel})`
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(
    `PAGOS REALIZADOS Y FALTANTES POR GRUPO (${reconciliation.periodLabel.toUpperCase()})`,
    105,
    52,
    { align: "center" }
  );
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(25, 54.5, 185, 54.5);

  // Tarjeta resumen global
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 58, 182, 22, 2.5, 2.5, "FD");
  doc.setFillColor(0, 183, 164);
  doc.rect(14, 58, 2.5, 22, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Grupos: ${reconciliation.groups.length}   |   Atletas Evaluados: ${reconciliation.totalAthletes}   |   Recaudación: ${reconciliation.collectionRate.toFixed(1)}%`,
    20,
    64.5
  );
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Esperado: $${reconciliation.totalExpected.toFixed(2)}`, 20, 73.5);
  doc.setTextColor(5, 150, 105);
  doc.text(`Realizado: $${reconciliation.totalPaid.toFixed(2)}`, 72, 73.5);
  doc.setTextColor(217, 119, 6);
  doc.text(`Por Verificar: $${reconciliation.totalPendingApproval.toFixed(2)}`, 118, 73.5);
  doc.setTextColor(225, 29, 72);
  doc.text(`Faltante: $${reconciliation.totalMissing.toFixed(2)}`, 166, 73.5);

  let y = 88;

  const ensureSpace = (needed: number) => {
    if (y + needed > 240) {
      drawSynergiaFooter(doc);
      doc.addPage();
      drawSynergiaLetterhead(
        doc,
        `Conciliación de Pagos por Grupos (${reconciliation.periodLabel})`
      );
      y = 54;
    }
  };

  for (const grp of reconciliation.groups) {
    ensureSpace(22);

    // Encabezado del grupo
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, y - 4, 182, 12, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${grp.category} (Tarifa: $${grp.monthlyFee.toFixed(2)}/mes)`, 17, y + 0.5);
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Atletas: ${grp.athletesCount} | Solvente: ${grp.solventCount} | Parcial: ${grp.partialCount} | Pendiente: ${grp.pendingCount} | Esperado: $${grp.expectedAmount.toFixed(2)} | Realizado: $${grp.paidAmount.toFixed(2)} | Faltante: $${grp.missingAmount.toFixed(2)}`,
      17,
      y + 5.5
    );
    y += 12;

    // Cabecera de atletas
    doc.setFillColor(15, 23, 42);
    doc.rect(14, y - 4, 182, 6.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.text("Código", 16, y);
    doc.text("Atleta", 44, y);
    doc.text(scope.mode === "year" ? "Meses Pag/Esp" : "Tarifa", 114, y, {
      align: "right",
    });
    doc.text("Esperado", 136, y, { align: "right" });
    doc.text("Realizado", 158, y, { align: "right" });
    doc.text("Faltante", 177, y, { align: "right" });
    doc.text("Estado", 194, y, { align: "right" });
    y += 5.5;

    grp.athletes.forEach((ath, idx) => {
      ensureSpace(7);
      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y - 3.8, 182, 5.5, "F");
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.1);
      doc.setTextColor(15, 23, 42);
      doc.text(ath.athleteId.slice(0, 16), 16, y);
      doc.text(ath.fullName.slice(0, 32), 44, y);
      doc.text(
        scope.mode === "year"
          ? `${ath.paidMonthsCount}/${ath.activeMonths}`
          : `$${ath.monthlyFee.toFixed(2)}`,
        114,
        y,
        { align: "right" }
      );
      doc.text(`$${ath.expectedAmount.toFixed(2)}`, 136, y, { align: "right" });
      doc.setTextColor(5, 150, 105);
      doc.text(`$${ath.paidAmount.toFixed(2)}`, 158, y, { align: "right" });
      doc.setTextColor(ath.missingAmount > 0 ? 225 : 100, ath.missingAmount > 0 ? 29 : 116, ath.missingAmount > 0 ? 72 : 139);
      doc.text(`$${ath.missingAmount.toFixed(2)}`, 177, y, { align: "right" });

      doc.setFont("helvetica", "bold");
      if (ath.statusLabel === "Solvente") {
        doc.setTextColor(5, 150, 105);
      } else if (ath.statusLabel === "Abono Parcial") {
        doc.setTextColor(217, 119, 6);
      } else {
        doc.setTextColor(225, 29, 72);
      }
      doc.text(ath.statusLabel, 194, y, { align: "right" });
      y += 5.5;
    });

    y += 4;
  }

  drawSynergiaFooter(doc);
  const fileSuffix = scope.mode === "month" ? scope.monthKey : `Anual_${scope.year}`;
  doc.save(`SYNERGIA_Pagos_Por_Grupos_${fileSuffix}.pdf`);
}

export function generateGroupPaymentsExcel(
  state: SynergiaState,
  scope: ReportScope
): void {
  const reconciliation = computeGroupReconciliation(state, scope);
  const wb = XLSX.utils.book_new();

  // Hoja 1: Resumen por Grupos
  const groupRows = reconciliation.groups.map((g) => ({
    Grupo: g.category,
    TarifaMensualUSD: Number(g.monthlyFee.toFixed(2)),
    Atletas: g.athletesCount,
    Solventes: g.solventCount,
    AbonoParcial: g.partialCount,
    Pendientes: g.pendingCount,
    EsperadoUSD: Number(g.expectedAmount.toFixed(2)),
    RealizadoUSD: Number(g.paidAmount.toFixed(2)),
    PorVerificarUSD: Number(g.pendingApprovalAmount.toFixed(2)),
    FaltanteUSD: Number(g.missingAmount.toFixed(2)),
    RecaudacionPct: Number(g.collectionRate.toFixed(1)),
  }));
  const wsGroups = XLSX.utils.json_to_sheet(
    groupRows.length > 0
      ? groupRows
      : [{ Mensaje: "Sin grupos con atletas registrados" }]
  );
  wsGroups["!cols"] = [
    { wch: 42 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsGroups, "Resumen por Grupos");

  // Hoja 2: Detalle por Atleta (incluye columnas Ene..Dic si es Año Completo)
  const detailRows = reconciliation.groups.flatMap((g) =>
    g.athletes.map((ath) => {
      const base: Record<string, string | number> = {
        Grupo: ath.category,
        CodigoAtleta: ath.athleteId,
        NombreCompleto: ath.fullName,
        Cedula: ath.documentId,
        TarifaMensualUSD: Number(ath.monthlyFee.toFixed(2)),
        MesesActivos: ath.activeMonths,
        MesesPagados: ath.paidMonthsCount,
        MesesFaltantes: ath.missingMonthsCount,
        EsperadoUSD: Number(ath.expectedAmount.toFixed(2)),
        RealizadoUSD: Number(ath.paidAmount.toFixed(2)),
        PorVerificarUSD: Number(ath.pendingApprovalAmount.toFixed(2)),
        FaltanteUSD: Number(ath.missingAmount.toFixed(2)),
        Estado: ath.statusLabel,
      };
      if (scope.mode === "year") {
        MONTH_SHORT_LABELS.forEach((mLabel, idx) => {
          const mm = String(idx + 1).padStart(2, "0");
          base[mLabel] = Number((ath.monthlyPaidMap[mm] ?? 0).toFixed(2));
        });
      }
      return base;
    })
  );
  const wsDetail = XLSX.utils.json_to_sheet(
    detailRows.length > 0
      ? detailRows
      : [{ Mensaje: "Sin atletas en los grupos seleccionados" }]
  );
  wsDetail["!cols"] = [
    { wch: 38 },
    { wch: 18 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 13 },
    { wch: 13 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, "Detalle Atletas");

  // Hoja 3: Solo Faltantes por Cobrar
  const missingRows = detailRows.filter(
    (r) => typeof r.FaltanteUSD === "number" && r.FaltanteUSD > 0
  );
  const wsMissing = XLSX.utils.json_to_sheet(
    missingRows.length > 0
      ? missingRows
      : [{ Mensaje: "Todos los atletas están solventes en este período" }]
  );
  wsMissing["!cols"] = wsDetail["!cols"];
  XLSX.utils.book_append_sheet(wb, wsMissing, "Faltantes por Cobrar");

  const fileSuffix = scope.mode === "month" ? scope.monthKey : `Anual_${scope.year}`;
  XLSX.writeFile(wb, `SYNERGIA_Pagos_Por_Grupos_${fileSuffix}.xlsx`);
}
