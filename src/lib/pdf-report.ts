"use client";

import { jsPDF } from "jspdf";
import {
  AccountingCreditEntry,
  AccountingDebitEntry,
  AthletePayment,
  AthleteProfile,
  RegistrationApplication,
} from "./synergia-store";
import { AnalyticsState, formatDuration } from "./analytics-store";
import { DANIELA_SIGNATURE_PNG, FELIX_SIGNATURE_PNG } from "./pdf-signatures";

function drawSynergiaLetterhead(doc: jsPDF, subtitle: string): void {
  // Marco doble ejecutivo de hoja membretada
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.rect(7, 7, 196, 283);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.rect(9, 9, 192, 279);

  // Cabecera membretada oficial SYNERGIA ALL STARS
  doc.setFillColor(7, 11, 20);
  doc.rect(9, 9, 192, 33, "F");

  // Acento lateral izquierdo morado + turquesa
  doc.setFillColor(126, 61, 151);
  doc.rect(9, 9, 4.5, 33, "F");
  doc.setFillColor(0, 183, 164);
  doc.rect(13.5, 9, 2, 33, "F");

  // Franja dual inferior turquesa y morado del logo
  doc.setFillColor(0, 183, 164);
  doc.rect(9, 42, 115, 2.4, "F");
  doc.setFillColor(126, 61, 151);
  doc.rect(124, 42, 77, 2.4, "F");

  // Emblema circular derecho
  doc.setFillColor(126, 61, 151);
  doc.roundedRect(158, 13.5, 37, 9.5, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("ALL STAR CLUB", 176.5, 19.8, { align: "center" });

  // Título principal y subtítulo
  doc.setTextColor(0, 183, 164);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("SYNERGIA ALL STARS", 20, 20.5);

  doc.setTextColor(241, 245, 249);
  doc.setFontSize(9.8);
  doc.setFont("helvetica", "normal");
  doc.text(`Club Deportivo Exclusivo de Porrismo · ${subtitle}`, 20, 27.5);

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.6);
  doc.text(
    "Sedes: Los Dos Caminos (Av. El Centro) / Bellas Artes (GAN) · Caracas, Venezuela",
    20,
    35.5
  );

  doc.setTextColor(148, 163, 184);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.text(`Emisión: ${new Date().toLocaleDateString("es-ES")}`, 195, 35.5, {
    align: "right",
  });
}

function drawSynergiaFooter(doc: jsPDF): void {
  // Firmas digitales oficiales (Director/a y Subdirector/a)
  try {
    doc.addImage(DANIELA_SIGNATURE_PNG, "PNG", 40, 249, 36, 16);
    doc.addImage(FELIX_SIGNATURE_PNG, "PNG", 134, 249, 36, 16);
  } catch {
    // fallback to lines/labels if image decode is unavailable
  }

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(32, 266.5, 84, 266.5);
  doc.line(126, 266.5, 178, 266.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Daniela Manzanilla", 58, 270.5, { align: "center" });
  doc.text("Félix Orta", 152, 270.5, { align: "center" });

  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.text("Director/a · SYNERGIA ALL STARS", 58, 274.5, { align: "center" });
  doc.text("Subdirector/a · SYNERGIA ALL STARS", 152, 274.5, { align: "center" });

  doc.setFillColor(0, 183, 164);
  doc.rect(8, 281, 118, 1.5, "F");
  doc.setFillColor(126, 61, 151);
  doc.rect(126, 281, 76, 1.5, "F");

  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(
    "SYNERGIA ALL STARS · Documento Oficial · Escuela Exclusiva de Porrismo",
    105,
    286.5,
    { align: "center" }
  );
}

export function generateEvaluationPdf(app: RegistrationApplication): void {
  if (!app.evaluation) return;

  const doc = new jsPDF();
  const ev = app.evaluation;

  drawSynergiaLetterhead(doc, "Reporte Oficial de Evaluación Deportiva");

  // Tarjeta de Datos del Aspirante
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 50, 182, app.isMinor && app.repName ? 44 : 38, 3, 3, "FD");

  // Barra lateral turquesa de la tarjeta
  doc.setFillColor(0, 183, 164);
  doc.rect(14, 50, 2.5, app.isMinor && app.repName ? 44 : 38, "F");

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("DATOS DEL ASPIRANTE Y EVALUACIÓN", 20, 58);

  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.text(`Nombre del Atleta: ${app.fullName}`, 20, 65);
  doc.text(`Documento: ${app.documentId}   |   Edad: ${app.age} años`, 20, 71);
  let infoY = 77;
  if (app.isMinor && app.repName) {
    doc.text(
      `Representante: ${app.repName} (${app.repRelationship ?? "Representante"}) · Doc: ${app.repDocumentId ?? ""}`,
      20,
      infoY
    );
    infoY += 6;
  }
  doc.text(`Formulario: ${ev.formName}`, 20, infoY);
  infoY += 6;
  doc.text(
    `Grupo: ${ev.category}   |   Fecha: ${new Date(ev.evaluatedAt).toLocaleString("es-ES")}`,
    20,
    infoY
  );

  // Tabla de Criterios
  let y = app.isMinor && app.repName ? 104 : 98;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(14, y - 6, 182, 9, 1.5, 1.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("Actividad / Criterio Evaluado", 18, y);
  doc.text("Estado", 122, y);
  doc.text("Pond.", 148, y);
  doc.text("Nota", 174, y);

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);

  ev.items.forEach((item, index) => {
    if (y > 235) {
      drawSynergiaFooter(doc);
      doc.addPage();
      drawSynergiaLetterhead(doc, "Reporte Oficial de Evaluación (Cont.)");
      y = 54;
    }
    const descLines = doc.splitTextToSize(item.description, 98);
    const rowHeight = Math.max(8.5, descLines.length * 5 + 3.5);

    if (index % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 5.2, 182, rowHeight, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y - 5.2 + rowHeight, 196, y - 5.2 + rowHeight);

    doc.setTextColor(15, 23, 42);
    doc.text(descLines, 18, y);
    if (item.checked) {
      doc.setTextColor(5, 150, 105);
      doc.setFont("helvetica", "bold");
      doc.text("Cumplido", 122, y);
    } else {
      doc.setTextColor(100, 116, 139);
      doc.setFont("helvetica", "normal");
      doc.text("Pendiente", 122, y);
    }
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(`${item.weight} pts`, 148, y);
    doc.setFont("helvetica", "bold");
    doc.text(`${item.score} pts`, 174, y);
    doc.setFont("helvetica", "normal");

    y += rowHeight;
  });

  // Caja de Calificación Total
  y += 6;
  const pct = ev.maxScore > 0 ? Math.round((ev.totalScore / ev.maxScore) * 100) : 0;
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.roundedRect(14, y, 182, app.assignedCategory || app.assignedPosition ? 22 : 14, 2.5, 2.5, "FD");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text(
    `CALIFICACIÓN TOTAL: ${ev.totalScore} / ${ev.maxScore} pts (${pct}%)`,
    18,
    y + 9
  );

  if (app.assignedCategory || app.assignedPosition) {
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Grupo asignado: ${app.assignedCategory ?? "Por definir"}   |   Posición: ${app.assignedPosition ?? "Por definir"}`,
      18,
      y + 16.5
    );
    y += 28;
  } else {
    y += 20;
  }

  if (ev.coachNotes) {
    doc.setFillColor(250, 245, 255);
    doc.setDrawColor(126, 61, 151);
    doc.setLineWidth(0.4);
    const notesLines = doc.splitTextToSize(ev.coachNotes, 170);
    const boxH = Math.max(18, notesLines.length * 5 + 12);
    doc.roundedRect(14, y, 182, boxH, 2.5, 2.5, "FD");
    doc.setFillColor(126, 61, 151);
    doc.rect(14, y, 2.5, boxH, "F");

    doc.setTextColor(88, 28, 135);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("Observaciones del Entrenador:", 20, y + 7);
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    doc.text(notesLines, 20, y + 13);
  }

  // Firmas oficiales
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(22, 266, 88, 266);
  doc.line(122, 266, 188, 266);
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Entrenador / Evaluador", 55, 271, { align: "center" });
  doc.text("Dirección General SYNERGIA ALL STARS", 155, 271, { align: "center" });

  drawSynergiaFooter(doc);

  const safeName = app.fullName.replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`Evaluacion_${safeName}.pdf`);
}

export function generateAthleteProfilePdf(athlete: AthleteProfile): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Perfil Oficial del Atleta");

  // Título centrado bien separado del cintillo membretado
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.text("PERFIL OFICIAL DEL ATLETA", 105, 53, { align: "center" });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(70, 55.5, 140, 55.5);

  // Tarjeta 1: Datos del Deportista + Foto Carnet a la derecha (sin tocar el membrete)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 60, 182, 54, 3, 3, "FD");
  doc.setFillColor(0, 183, 164);
  doc.rect(14, 60, 2.5, 54, "F");

  // Marco de foto tipo carnet
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.5);
  doc.roundedRect(156, 65, 34, 43, 2, 2, "FD");
  if (athlete.photoDataUrl && athlete.photoDataUrl.startsWith("data:image/")) {
    try {
      const format = athlete.photoDataUrl.includes("image/png") ? "PNG" : "JPEG";
      doc.addImage(athlete.photoDataUrl, format, 157, 66, 32, 41);
    } catch {
      // ignorar si la imagen no es compatible con jsPDF
    }
  } else {
    doc.setTextColor(148, 163, 184);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("Sin foto", 173, 88, { align: "center" });
  }

  let y = 67;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("1. DATOS PERSONALES DEL DEPORTISTA", 20, y);
  y += 6.5;

  doc.setFontSize(9.2);
  const addField = (label: string, val: string, maxW = 132) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    const labelTxt = `${label}: `;
    doc.text(labelTxt, 20, y);
    const labelW = doc.getTextWidth(labelTxt);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    const lines = doc.splitTextToSize(val, Math.max(40, maxW - labelW));
    doc.text(lines, 20 + labelW, y);
    y += Math.max(5.5, lines.length * 4.8);
  };

  addField("Nombre Completo", athlete.fullName);
  addField("ID Oficial", `${athlete.athleteId}   |   Cédula: ${athlete.documentId || "N/A"}`);
  addField("Nacimiento / Edad", `${athlete.birthDate || "N/A"} (${athlete.age} años)`);
  addField("Grupo", `${athlete.category} · ${athlete.position}`);
  addField(
    "Ingreso al Club",
    athlete.clubJoinDate || athlete.formalizedAt.slice(0, 10)
  );
  addField("Dirección", athlete.homeAddress || "No registrada", 132);

  // Tarjeta 2: Información Médica y Alergias
  let cardY = 119;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, cardY, 182, 36, 3, 3, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(14, cardY, 2.5, 36, "F");

  y = cardY + 7;
  doc.setTextColor(88, 28, 135);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("2. INFORMACIÓN MÉDICA Y ALERGIAS", 20, y);
  y += 6.5;

  doc.setFontSize(9.2);
  addField("Tipo de Sangre", athlete.bloodType || "No registrado", 172);
  addField(
    "Condición médica / lesión previa",
    athlete.hasMedicalCondition
      ? `SÍ — ${athlete.medicalConditionDetail || "Sin detalle"}`
      : "NO",
    172
  );
  addField(
    "Alergias a medicamentos",
    athlete.hasAllergies
      ? `SÍ — ${athlete.allergiesDetail || "Sin detalle"}`
      : "NO",
    172
  );

  // Tarjeta 3: Datos del Representante y Contacto
  cardY = 160;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, cardY, 182, 36, 3, 3, "FD");
  doc.setFillColor(0, 183, 164);
  doc.rect(14, cardY, 2.5, 36, "F");

  y = cardY + 7;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("3. DATOS DEL REPRESENTANTE / CONTACTO", 20, y);
  y += 6.5;

  doc.setFontSize(9.2);
  addField(
    "Representante",
    `${athlete.repName || athlete.fullName} (C.I.: ${athlete.repDocumentId || athlete.documentId || "N/A"})`,
    172
  );
  addField(
    "Contacto Principal",
    athlete.repPhone || athlete.phone || "No registrado",
    172
  );
  addField(
    "Contacto Secundario",
    athlete.repSecondaryPhone || athlete.emergencyPhone || "No registrado",
    172
  );

  // Tarjeta 4: Documentos y Compromisos Legales
  cardY = 201;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, cardY, 182, 42, 3, 3, "FD");
  doc.setFillColor(15, 23, 42);
  doc.rect(14, cardY, 2.5, 42, "F");

  y = cardY + 7;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("4. DOCUMENTOS Y COMPROMISOS LEGALES", 20, y);
  y += 6.5;

  doc.setFontSize(9);
  addField(
    "Partida / Cédula Deportista",
    athlete.athleteIdDocName ? `Adjunto (${athlete.athleteIdDocName})` : "Pendiente",
    172
  );
  addField(
    "Foto Carnet (Fondo Blanco)",
    athlete.photoDataUrl ? "Adjunta" : "Pendiente",
    172
  );
  addField(
    "Cédula del Representante",
    athlete.repIdDocName ? `Adjunto (${athlete.repIdDocName})` : "Pendiente",
    172
  );
  addField(
    "Términos y Relevo",
    `${athlete.acceptedTerms ? "Términos ACEPTADOS" : "Términos pendientes"}   |   ${athlete.acceptedWaiver ? "Relevo ACEPTADO" : "Relevo pendiente"}`,
    172
  );

  // Firmas oficiales centradas
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(22, 265, 88, 265);
  doc.line(122, 265, 188, 265);
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Firma del Representante / Atleta", 55, 270, { align: "center" });
  doc.text("Dirección General SYNERGIA ALL STARS", 155, 270, { align: "center" });

  drawSynergiaFooter(doc);

  const safeName = athlete.fullName.replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`Perfil_del_Atleta_${safeName}.pdf`);
}

export function generateAthletesListPdf(
  athletes: AthleteProfile[],
  categoryLabel: string
): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Listado Oficial de Atletas en la Academia");

  // Título centrado separado del cintillo
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("LISTADO OFICIAL DE ATLETAS", 105, 53, { align: "center" });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(68, 55.5, 142, 55.5);

  // Tarjeta resumen del filtro
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 60, 182, 16, 2.5, 2.5, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(14, 60, 2.5, 16, "F");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(`Filtro Aplicado: ${categoryLabel}`, 20, 66.5);
  doc.setFont("helvetica", "normal");
  doc.text(`Total de Atletas Registrados: ${athletes.length}`, 20, 72.5);

  const drawTableHeader = (startY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(14, startY - 5.5, 182, 8.5, 1.5, 1.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("#", 16.5, startY);
    doc.text("ID Oficial", 23, startY);
    doc.text("Nombre Completo", 57, startY);
    doc.text("Edad", 110, startY);
    doc.text("Grupo", 122, startY);
    doc.text("Teléfono", 166, startY);
  };

  let y = 86;
  drawTableHeader(y);
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);

  athletes.forEach((ath, idx) => {
    const idLines = doc.splitTextToSize(ath.athleteId, 32);
    const nameLines = doc.splitTextToSize((ath.fullName || "").trim().toUpperCase(), 50);
    const catShort = ath.category.split("(")[0].trim();
    const catLines = doc.splitTextToSize(catShort, 40);
    const phoneStr = (ath.repPhone || ath.phone || "N/A").trim();
    const phoneLines = doc.splitTextToSize(phoneStr, 28);

    const maxLines = Math.max(
      idLines.length,
      nameLines.length,
      catLines.length,
      phoneLines.length
    );
    const rowHeight = Math.max(7.5, maxLines * 4.5 + 3);

    if (y + rowHeight > 272) {
      drawSynergiaFooter(doc);
      doc.addPage();
      drawSynergiaLetterhead(doc, "Listado Oficial de Atletas (Cont.)");
      y = 56;
      drawTableHeader(y);
      y += 7;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
    }

    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 4.5, 182, rowHeight, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y - 4.5 + rowHeight, 196, y - 4.5 + rowHeight);

    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), 16.5, y);
    doc.text(idLines, 23, y);
    doc.text(nameLines, 57, y);
    doc.text(`${ath.age}`, 110, y);
    doc.text(catLines, 122, y);
    doc.text(phoneLines, 166, y);

    y += rowHeight;
  });

  drawSynergiaFooter(doc);
  doc.save(`Listado_Atletas_SYNERGIA_${athletes.length}.pdf`);
}

export function generateAnalyticsPdf(analytics: AnalyticsState): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Reporte Oficial de Estadísticas y Métricas Web");

  const avgSeconds =
    analytics.totalVisits > 0
      ? analytics.totalDurationSeconds / analytics.totalVisits
      : 0;
  const rankedSections = Object.entries(analytics.sectionViews).sort(
    (a, b) => b[1] - a[1]
  );
  const topSection = rankedSections[0] ?? ["Inicio", 0];
  const rankedCountries = Object.entries(analytics.visitsByCountry).sort(
    (a, b) => b[1] - a[1]
  );
  const totalCountryVisits = Math.max(
    1,
    rankedCountries.reduce((s, [, v]) => s + v, 0)
  );

  let y = 46;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("1. RESUMEN GENERAL DE MÉTRICAS", 14, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Fecha de Emisión: ${new Date().toLocaleString("es-ES")}`, 14, y);
  y += 6;
  doc.text(`Visitas Totales: ${analytics.totalVisits}`, 14, y);
  y += 6;
  doc.text(
    `Tiempo Total de Duración en Página: ${formatDuration(analytics.totalDurationSeconds)}`,
    14,
    y
  );
  y += 6;
  doc.text(
    `Tiempo Promedio de Duración por Visita: ${formatDuration(avgSeconds)}`,
    14,
    y
  );
  y += 6;
  doc.text(
    `Contenido Más Visto: ${topSection[0]} (${topSection[1]} vistas)`,
    14,
    y
  );

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("2. CONTENIDO MÁS VISTO", 14, y);
  y += 7;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 5, 182, 7, "F");
  doc.setFontSize(9.5);
  doc.text("Sección / Contenido", 16, y);
  doc.text("Vistas", 168, y);
  y += 7;

  doc.setFont("helvetica", "normal");
  rankedSections.forEach(([section, views]) => {
    doc.text(section, 16, y);
    doc.text(String(views), 168, y);
    y += 6;
  });

  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("3. VISITAS POR PAÍS", 14, y);
  y += 7;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 5, 182, 7, "F");
  doc.setFontSize(9.5);
  doc.text("País / Región", 16, y);
  doc.text("Visitas", 140, y);
  doc.text("Porcentaje", 170, y);
  y += 7;

  doc.setFont("helvetica", "normal");
  if (rankedCountries.length === 0) {
    doc.text("Sin visitas registradas por país.", 16, y);
    y += 6;
  } else {
    rankedCountries.forEach(([country, count]) => {
      const pct = Math.round((count / totalCountryVisits) * 100);
      doc.text(country, 16, y);
      doc.text(String(count), 140, y);
      doc.text(`${pct}%`, 170, y);
      y += 6;
    });
  }

  doc.setDrawColor(100, 116, 139);
  doc.line(14, 265, 90, 265);
  doc.setFontSize(8.5);
  doc.text("Dirección General · SYNERGIA ALL STARS", 16, 270);

  doc.save("Reporte_Estadisticas_SYNERGIA.pdf");
}

export interface AccountingLedgerPdfParams {
  monthKey: string;
  approvedPayments: AthletePayment[];
  specialCredits: AccountingCreditEntry[];
  debitExpenses: AccountingDebitEntry[];
}

export function generateAccountingLedgerPdf({
  monthKey,
  approvedPayments,
  specialCredits,
  debitExpenses,
}: AccountingLedgerPdfParams): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Libro Contable General · Conciliación Bancaria");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("LIBRO CONTABLE GENERAL (CRÉDITOS Y DÉBITOS)", 105, 52, {
    align: "center",
  });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(48, 54.5, 162, 54.5);

  const totalMonthlyFees = approvedPayments.reduce((s, p) => s + p.amount, 0);
  const totalSpecial = specialCredits.reduce((s, c) => s + c.amount, 0);
  const totalCredits = totalMonthlyFees + totalSpecial;
  const totalDebits = debitExpenses.reduce((s, d) => s + d.amount, 0);
  const netBalance = totalCredits - totalDebits;

  // Tarjeta resumen del período
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 59, 182, 24, 2.5, 2.5, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(14, 59, 2.5, 24, "F");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(`Período Contable: ${monthKey}`, 20, 65.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Abonos Mensualidad: $${totalMonthlyFees.toFixed(2)}   |   Ingresos Especiales: $${totalSpecial.toFixed(2)}`,
    20,
    71.5
  );
  doc.setFont("helvetica", "bold");
  doc.setTextColor(5, 150, 105);
  doc.text(`Total Créditos: +$${totalCredits.toFixed(2)}`, 20, 78);
  doc.setTextColor(225, 29, 72);
  doc.text(`Total Débitos: -$${totalDebits.toFixed(2)}`, 82, 78);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Saldo en Libro: ${netBalance >= 0 ? "+" : "-"}$${Math.abs(netBalance).toFixed(2)}`,
    144,
    78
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
      typeLabel: "CRÉDITO · Mens.",
      refLabel: p.reference ? `${p.reference}` : p.method.toUpperCase(),
      conceptLabel: `${p.athleteName} (${p.athleteId})${p.bank ? ` · ${p.bank}` : ""}`,
      credit: p.amount,
      debit: 0,
    })),
    ...specialCredits.map((c) => ({
      sortDate: c.date || c.createdAt,
      dateLabel: (c.date || c.createdAt).slice(0, 10),
      typeLabel: `CRÉDITO · ${c.source}`,
      refLabel: c.notes ? c.notes.slice(0, 18) : "ESPECIAL",
      conceptLabel: c.concept,
      credit: c.amount,
      debit: 0,
    })),
    ...debitExpenses.map((d) => ({
      sortDate: d.date || d.createdAt,
      dateLabel: (d.date || d.createdAt).slice(0, 10),
      typeLabel: `DÉBITO · ${d.category}`,
      refLabel: d.documentNumber || "S/N",
      conceptLabel: `${d.concept} (${d.beneficiary})`,
      credit: 0,
      debit: d.amount,
    })),
  ].sort((a, b) => a.sortDate.localeCompare(b.sortDate));

  const drawLedgerHeader = (startY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(14, startY - 5, 182, 8, 1.5, 1.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.text("Fecha", 16, startY);
    doc.text("Tipo", 36, startY);
    doc.text("Ref / Doc", 68, startY);
    doc.text("Concepto / Detalle", 93, startY);
    doc.text("Crédito", 152, startY, { align: "right" });
    doc.text("Débito", 173, startY, { align: "right" });
    doc.text("Saldo", 194, startY, { align: "right" });
  };

  let y = 92;
  drawLedgerHeader(y);
  y += 6.5;

  let runningBalance = 0;

  if (rows.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      "No hay movimientos de créditos ni débitos registrados en este período.",
      105,
      y + 8,
      { align: "center" }
    );
    y += 18;
  } else {
    rows.forEach((row, idx) => {
      runningBalance += row.credit - row.debit;
      const typeLines = doc.splitTextToSize(row.typeLabel, 30);
      const refLines = doc.splitTextToSize(row.refLabel, 23);
      const conceptLines = doc.splitTextToSize(row.conceptLabel, 44);
      const maxLines = Math.max(
        typeLines.length,
        refLines.length,
        conceptLines.length
      );
      const rowHeight = Math.max(7, maxLines * 4 + 2.5);

      if (y + rowHeight > 255) {
        drawSynergiaFooter(doc);
        doc.addPage();
        drawSynergiaLetterhead(doc, `Libro Contable ${monthKey} (Cont.)`);
        y = 55;
        drawLedgerHeader(y);
        y += 6.5;
      }

      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y - 4, 182, rowHeight, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(14, y + rowHeight - 4, 196, y + rowHeight - 4);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text(row.dateLabel, 16, y);
      doc.text(typeLines, 36, y);
      doc.text(refLines, 68, y);
      doc.text(conceptLines, 93, y);

      doc.setFont("helvetica", "bold");
      if (row.credit > 0) {
        doc.setTextColor(5, 150, 105);
        doc.text(`+$${row.credit.toFixed(2)}`, 152, y, { align: "right" });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text("-", 152, y, { align: "right" });
      }

      if (row.debit > 0) {
        doc.setTextColor(225, 29, 72);
        doc.text(`-$${row.debit.toFixed(2)}`, 173, y, { align: "right" });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text("-", 173, y, { align: "right" });
      }

      doc.setTextColor(15, 23, 42);
      doc.text(
        `${runningBalance >= 0 ? "" : "-"}$${Math.abs(runningBalance).toFixed(2)}`,
        194,
        y,
        { align: "right" }
      );

      y += rowHeight;
    });
  }

  // Cuadro de Conciliación Bancaria
  if (y + 38 > 272) {
    drawSynergiaFooter(doc);
    doc.addPage();
    drawSynergiaLetterhead(doc, `Conciliación Bancaria · ${monthKey}`);
    y = 58;
  } else {
    y += 6;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, y, 182, 28, 2.5, 2.5, "FD");
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("CUADRO DE CONCILIACIÓN BANCARIA", 20, y + 6.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text(
    `Saldo Final según Libro SYNERGIA: ${netBalance >= 0 ? "+" : "-"}$${Math.abs(netBalance).toFixed(2)}`,
    20,
    y + 13
  );
  doc.text(
    "Saldo según Estado de Cuenta Bancario: $________________",
    20,
    y + 19.5
  );
  doc.text("Diferencia por Conciliar: $________________", 118, y + 19.5);
  doc.text("Revisado por: __________________________", 20, y + 25.5);
  doc.text("Firma Dirección: ________________________", 118, y + 25.5);

  drawSynergiaFooter(doc);
  doc.save(`Libro_Contable_SYNERGIA_${monthKey}.pdf`);
}

export interface AttendanceReportRow {
  athleteId: string;
  fullName: string;
  category: string;
  presentCount: number;
  absentCount: number;
}

export interface AttendanceGroupSummaryRow {
  category: string;
  totalAthletes: number;
  presentCount: number;
  absentCount: number;
}

export function generateAttendanceReportPdf(params: {
  categoryLabel: string;
  periodLabel: string;
  totalSessionDays: number;
  totalAthletes: number;
  totalPresent: number;
  totalAbsent: number;
  groupSummary: AttendanceGroupSummaryRow[];
  rows: AttendanceReportRow[];
}): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Reporte Oficial de Asistencia e Inasistencia");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("REPORTE OFICIAL DE ASISTENCIA", 105, 53, { align: "center" });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(63, 55.5, 147, 55.5);

  // Tarjeta resumen
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 60, 182, 22, 2.5, 2.5, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(14, 60, 2.5, 22, "F");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`Categoría / Grupo: ${params.categoryLabel}`, 20, 66.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Período: ${params.periodLabel} · Días / Jornadas: ${params.totalSessionDays}`,
    20,
    72.5
  );
  doc.text(
    `Atletas: ${params.totalAthletes} · Asistencias: ${params.totalPresent} · Inasistencias: ${params.totalAbsent}`,
    20,
    78.5
  );

  let y = 90;

  // Resumen por grupos (si aplica)
  if (params.groupSummary.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text("RESUMEN POR GRUPOS", 14, y);
    y += 5;

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(14, y - 4.5, 182, 7.5, 1.5, 1.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text("Grupo / Categoría", 17, y);
    doc.text("Total", 125, y);
    doc.text("Asistieron", 146, y);
    doc.text("No Asistieron", 172, y);
    y += 6.5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    params.groupSummary.forEach((g, idx) => {
      if (y > 268) {
        drawSynergiaFooter(doc);
        doc.addPage();
        drawSynergiaLetterhead(doc, "Reporte de Asistencia (Cont.)");
        y = 56;
      }
      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y - 4, 182, 6.5, "F");
      }
      doc.setTextColor(15, 23, 42);
      doc.text(g.category.split("(")[0].trim(), 17, y);
      doc.text(String(g.totalAthletes), 128, y);
      doc.setTextColor(5, 150, 105);
      doc.text(String(g.presentCount), 152, y);
      doc.setTextColor(225, 29, 72);
      doc.text(String(g.absentCount), 180, y);
      y += 6.5;
    });
    y += 6;
  }

  // Detalle por atleta
  const drawAthleteHeader = (startY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(14, startY - 5, 182, 8, 1.5, 1.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.text("#", 16.5, startY);
    doc.text("ID Oficial", 23, startY);
    doc.text("Nombre Completo", 55, startY);
    doc.text("Grupo", 112, startY);
    doc.text("Asist.", 152, startY);
    doc.text("Inasist.", 168, startY);
    doc.text("%", 187, startY);
  };

  if (y > 245) {
    drawSynergiaFooter(doc);
    doc.addPage();
    drawSynergiaLetterhead(doc, "Reporte de Asistencia (Cont.)");
    y = 56;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text("DETALLE POR ATLETA", 14, y);
  y += 6;
  drawAthleteHeader(y);
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);

  params.rows.forEach((row, idx) => {
    const nameLines = doc.splitTextToSize((row.fullName || "").trim().toUpperCase(), 54);
    const catShort = row.category.split("(")[0].trim();
    const catLines = doc.splitTextToSize(catShort, 36);
    const maxLines = Math.max(nameLines.length, catLines.length);
    const rowHeight = Math.max(7, maxLines * 4.3 + 2.5);

    if (y + rowHeight > 272) {
      drawSynergiaFooter(doc);
      doc.addPage();
      drawSynergiaLetterhead(doc, "Reporte de Asistencia (Cont.)");
      y = 56;
      drawAthleteHeader(y);
      y += 7;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
    }

    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 4.2, 182, rowHeight, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y - 4.2 + rowHeight, 196, y - 4.2 + rowHeight);

    const total = row.presentCount + row.absentCount;
    const pct = total > 0 ? Math.round((row.presentCount / total) * 100) : 0;

    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), 16.5, y);
    doc.text(row.athleteId, 23, y);
    doc.text(nameLines, 55, y);
    doc.text(catLines, 112, y);
    doc.setTextColor(5, 150, 105);
    doc.text(String(row.presentCount), 155, y);
    doc.setTextColor(225, 29, 72);
    doc.text(String(row.absentCount), 172, y);
    doc.setTextColor(15, 23, 42);
    doc.text(`${pct}%`, 186, y);

    y += rowHeight;
  });

  drawSynergiaFooter(doc);
  doc.save(`Reporte_Asistencia_SYNERGIA_${params.periodLabel.replace(/\s+/g, "_")}.pdf`);
}

export function generatePaymentReceiptPdf(
  payment: AthletePayment,
  athleteCategory?: string,
  options?: { print?: boolean }
): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Recibo Oficial de Pago");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("RECIBO DE PAGO OFICIAL", 105, 54, { align: "center" });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.6);
  doc.line(66, 56.5, 144, 56.5);

  // Banda de control del recibo
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 62, 182, 24, 2.5, 2.5, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(14, 62, 2.5, 24, "F");

  const statusText = payment.status.toUpperCase();
  const dateText = new Date(payment.createdAt).toLocaleString("es-VE");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`N° de Recibo: ${payment.id.toUpperCase()}`, 20, 69);
  doc.text(`Fecha de Registro: ${dateText}`, 20, 75.5);
  doc.text(`Estado: ${statusText}`, 20, 82);

  // Monto destacado a la derecha
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(140, 65.5, 50, 17, 2, 2, "F");
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.5);
  doc.text("MONTO CANCELADO", 165, 71, { align: "center" });
  doc.setTextColor(0, 183, 164);
  doc.setFontSize(13);
  doc.text(`$${payment.amount.toFixed(2)}`, 165, 79, { align: "center" });

  // Datos del Atleta
  let y = 95;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("DATOS DEL ATLETA", 14, y);
  y += 4;
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, 182, 24, 2.5, 2.5, "D");

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Nombre Completo:", 19, y + 7);
  doc.setFont("helvetica", "normal");
  doc.text((payment.athleteName || "").trim().toUpperCase(), 55, y + 7);

  doc.setFont("helvetica", "bold");
  doc.text("ID Oficial:", 19, y + 13.5);
  doc.setFont("helvetica", "normal");
  doc.text(payment.athleteId, 55, y + 13.5);

  doc.setFont("helvetica", "bold");
  doc.text("Grupo / Categoría:", 19, y + 20);
  doc.setFont("helvetica", "normal");
  doc.text(athleteCategory || "SYNERGIA ALL STARS", 55, y + 20);

  // Detalle del Pago
  y += 33;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("DETALLE DEL PAGO", 14, y);
  y += 4;
  doc.roundedRect(14, y, 182, 62, 2.5, 2.5, "D");

  const methodLabel = payment.method.replace("_", " ").toUpperCase();
  const conceptLabel =
    payment.paymentConceptLabel || `Mensualidad ${payment.monthKey}`;
  const planLabel =
    payment.paymentPlan === "abono"
      ? `Abono / Fraccionado${
          payment.installmentTotal && payment.installmentTotal > 1
            ? ` (Cuota ${payment.installmentNumber ?? 1}/${payment.installmentTotal})`
            : ""
        }`
      : "Pago Completo";

  const rows: Array<[string, string]> = [
    ["Concepto:", conceptLabel],
    ["Mes Correspondiente:", payment.monthKey],
    ["Modalidad:", planLabel],
    ["Método de Pago:", methodLabel],
    ["Banco / Plataforma:", payment.bank || "N/A"],
    ["Referencia:", payment.reference || "N/A"],
    [
      "Cédula / Teléfono:",
      `${payment.documentId || "N/A"}${payment.phone ? ` · ${payment.phone}` : ""}`,
    ],
    [
      "Verificación:",
      payment.reviewedBy
        ? `${payment.reviewedBy}${
            payment.reviewedAt
              ? ` (${new Date(payment.reviewedAt).toLocaleString("es-VE")})`
              : ""
          }`
        : statusText,
    ],
  ];

  let rowY = y + 7;
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 19, rowY);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(String(value).slice(0, 68), 62, rowY);
    rowY += 6.8;
  });

  if (payment.notes) {
    y += 68;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text("Observaciones:", 14, y);
    doc.setFont("helvetica", "normal");
    const noteLines = doc.splitTextToSize(payment.notes, 182);
    doc.text(noteLines, 14, y + 5.5);
    y += 14;
  } else {
    y += 72;
  }

  // Cuadro de control físico e impresión
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(14, y, 182, 26, 2.5, 2.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text("CONTROL FÍSICO DE CAJA Y ADMINISTRACIÓN", 20, y + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text("Recibido / Revisado por: ___________________________", 20, y + 15);
  doc.text("Firma y Sello SYNERGIA: ___________________________", 112, y + 15);
  doc.text(
    "Documento válido para control administrativo interno de SYNERGIA ALL STARS.",
    20,
    y + 22
  );

  drawSynergiaFooter(doc);

  const safeId = payment.athleteId.replace(/[^a-zA-Z0-9_-]/g, "");
  const fileName = `Recibo_Pago_${safeId}_${payment.monthKey}.pdf`;

  if (options?.print) {
    doc.autoPrint();
    const blobUrl = doc.output("bloburl");
    const win = typeof window !== "undefined" ? window.open(blobUrl, "_blank") : null;
    if (!win) {
      doc.save(fileName);
    }
    return;
  }

  doc.save(fileName);
}

export function generateAthleteConstanciaPdf(athlete: AthleteProfile): void {
  const doc = new jsPDF();
  drawSynergiaLetterhead(doc, "Constancia Deportiva Oficial");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("CONSTANCIA DEPORTIVA", 105, 58, { align: "center" });
  doc.setDrawColor(0, 183, 164);
  doc.setLineWidth(0.7);
  doc.line(58, 61, 152, 61);

  const monthsEs = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const now = new Date();
  const day = now.getDate();
  const monthName = monthsEs[now.getMonth()];
  const year = now.getFullYear();

  const fullName = (athlete.fullName || "").trim().toUpperCase();
  const docId = (athlete.documentId || "N/A").trim();
  const joinDate =
    athlete.clubJoinDate ||
    (athlete.formalizedAt ? athlete.formalizedAt.slice(0, 10) : `${year}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);

  const body1 =
    `Quien suscribe, la Dirección General de la Academia Deportiva SYNERGIA ALL STARS, ` +
    `hace constar por medio de la presente que el(la) atleta ${fullName}, ` +
    `titular del documento de identidad N° ${docId}, registrado(a) bajo el código oficial ` +
    `${athlete.athleteId}, pertenece activamente a nuestra academia deportiva de porrismo, ` +
    `desempeñándose en la categoría / grupo ${athlete.category}, ` +
    `desde el ${joinDate}.`;

  const body2 =
    `Durante su permanencia en nuestra institución, el(la) atleta ha cumplido con las normas ` +
    `disciplinarias, técnicas y deportivas establecidas por el cuerpo de entrenadores y la directiva ` +
    `de SYNERGIA ALL STARS.`;

  const body3 =
    `Constancia que se expide a solicitud de la parte interesada en la ciudad de Caracas, ` +
    `Venezuela, a los ${day} días del mes de ${monthName} del año ${year}.`;

  let y = 78;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);

  const lines1 = doc.splitTextToSize(body1, 168);
  doc.text(body1, 21, y, { align: "justify", maxWidth: 168, lineHeightFactor: 1.5 });
  y += lines1.length * 7 + 8;

  const lines2 = doc.splitTextToSize(body2, 168);
  doc.text(body2, 21, y, { align: "justify", maxWidth: 168, lineHeightFactor: 1.5 });
  y += lines2.length * 7 + 8;

  const lines3 = doc.splitTextToSize(body3, 168);
  doc.text(body3, 21, y, { align: "justify", maxWidth: 168, lineHeightFactor: 1.5 });
  y += lines3.length * 7 + 16;

  // Cuadro resumen de datos oficiales
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(21, y, 168, 26, 2.5, 2.5, "FD");
  doc.setFillColor(126, 61, 151);
  doc.rect(21, y, 2.5, 26, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`ATLETA: ${fullName}`, 28, y + 7.5);
  doc.setFont("helvetica", "normal");
  doc.text(`ID OFICIAL: ${athlete.athleteId}   ·   C.I / DOC: ${docId}`, 28, y + 14.5);
  doc.text(`GRUPO: ${athlete.category}   ·   INGRESO: ${joinDate}`, 28, y + 21.5);

  drawSynergiaFooter(doc);
  doc.save(`Constancia_Deportiva_SYNERGIA_${athlete.athleteId}.pdf`);
}
