import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import tceEmblemUrl from '../assets/tce-emblem.png';
import { formatDateShort, formatDateTime } from './dateUtils';

export function formatRegisterNumber(registerNumber) {
  const trimmed = typeof registerNumber === 'string' ? registerNumber.trim() : '';
  return trimmed || 'Not Provided';
}

export function resolveResultRegisterNumber(result, directory = null) {
  if (!result) return result;
  const byAttempt = result.backendAttemptId && directory?.byAttemptId?.[result.backendAttemptId];
  const byId = result.studentId && directory?.byStudentId?.[result.studentId];
  const byEmail = result.email && directory?.byEmail?.[String(result.email).toLowerCase()];
  const matched = byAttempt || byId || byEmail;
  return {
    ...result,
    registerNumber: formatRegisterNumber(
      matched ? matched.registerNumber : result.registerNumber
    ),
  };
}

function loadImageAsDataURL(src) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), 800);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 150;
        canvas.height = img.naturalHeight || 132;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    img.src = src;
  });
}

/**
 * Generates an A4 Portrait individual student result PDF using jsPDF.
 */
export async function generateResultPDF(result) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;

  doc.setDrawColor(129, 1, 0);
  doc.setLineWidth(0.8);
  doc.rect(10, 10, pageWidth - 20, 277);
  doc.setDrawColor(0, 32, 96);
  doc.setLineWidth(0.3);
  doc.rect(12, 12, pageWidth - 24, 273);

  const emblemDataUrl = await loadImageAsDataURL(tceEmblemUrl);
  if (emblemDataUrl) {
    doc.addImage(emblemDataUrl, 'PNG', margin, 17, 22, 20);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(129, 1, 0);
  doc.text('THIAGARAJAR COLLEGE OF ENGINEERING', pageWidth / 2 + 8, 23, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 75, 85);
  doc.text(
    'Madurai - 625 015, Tamil Nadu, India  |  Academic Project Prototype',
    pageWidth / 2 + 8,
    29,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 32, 96);
  doc.text('ONLINE EXAMINATION RESULT STATEMENT', pageWidth / 2 + 8, 36, { align: 'center' });

  doc.setDrawColor(129, 1, 0);
  doc.setLineWidth(0.5);
  doc.line(margin, 42, pageWidth - margin, 42);

  let y = 50;
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(220, 223, 228);
  doc.rect(margin, y, pageWidth - margin * 2, 34, 'FD');

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 32, 96);
  doc.text('CANDIDATE DETAILS', margin + 4, y + 7);

  const displayRegNo = formatRegisterNumber(result.registerNumber);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(31, 36, 45);
  doc.text(`Student Name: ${result.studentName}`, margin + 4, y + 14);
  doc.text(`Register Number: ${displayRegNo}`, margin + 105, y + 14);
  doc.text(`Result Ref ID: ${result.id}`, margin + 4, y + 21);
  doc.text(
    `Attempt #: ${result.attemptNumber || 1}   |   Attempt Status: ${result.attemptStatus || 'SUBMITTED'}`,
    margin + 105,
    y + 21
  );
  doc.text(`Email: ${result.email}`, margin + 4, y + 28);

  y += 42;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 223, 228);
  doc.rect(margin, y, pageWidth - margin * 2, 28, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 32, 96);
  doc.text('EXAMINATION DETAILS', margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(31, 36, 45);
  doc.text(`Examination: ${result.examTitle}`, margin + 4, y + 14);
  doc.text(`Subject: ${result.subject}`, margin + 4, y + 21);
  doc.text(`Submission Time: ${formatDateTime(result.submittedAt)}`, margin + 105, y + 21);

  const isTerminated = result.attemptStatus === 'TERMINATED';
  const passFailEnabled = Boolean(result.passFailEnabled);

  const tableRows = [
    ['Total Questions', String(result.totalQuestions)],
    ['Correct Answers', result.correctAnswers ?? '—'],
    ['Wrong Answers', result.wrongAnswers ?? '—'],
    ['Unanswered Questions', String(result.unansweredQuestions ?? '—')],
    [
      'Obtained Marks',
      result.obtainedMarks !== null && result.obtainedMarks !== undefined
        ? `${result.obtainedMarks} / ${result.maxMarks}`
        : '—',
    ],
    [
      'Percentage',
      result.percentage !== null && result.percentage !== undefined
        ? `${Number(result.percentage).toFixed(2)}%`
        : '—',
    ],
    ['Tab Switches Detected', String(result.tabSwitchCount || 0)],
    ['Attempt Status', result.attemptStatus || 'SUBMITTED'],
  ];

  if (passFailEnabled || isTerminated) {
    tableRows.push([
      'Result',
      isTerminated
        ? 'TERMINATED'
        : result.passed === true
        ? 'PASS'
        : result.passed === false
        ? 'FAIL'
        : 'SUBMITTED',
    ]);
  }

  y += 38;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Evaluation Metric', 'Recorded Value']],
    body: tableRows,
    headStyles: { fillColor: [0, 32, 96], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9, textColor: [31, 36, 45] },
    alternateRowStyles: { fillColor: [249, 250, 251] },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const finalY = doc.lastAutoTable.finalY + 10;
  const isNegativeOutcome = isTerminated || (passFailEnabled && result.passed === false);
  const isPositiveOutcome = !isTerminated && passFailEnabled && result.passed === true;

  if (isNegativeOutcome) {
    doc.setFillColor(253, 243, 243);
    doc.setDrawColor(129, 1, 0);
  } else if (isPositiveOutcome) {
    doc.setFillColor(236, 253, 243);
    doc.setDrawColor(27, 110, 65);
  } else {
    doc.setFillColor(240, 245, 252);
    doc.setDrawColor(0, 32, 96);
  }
  doc.rect(margin, finalY, pageWidth - margin * 2, 16, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(
    isNegativeOutcome ? 129 : isPositiveOutcome ? 27 : 0,
    isNegativeOutcome ? 1 : isPositiveOutcome ? 110 : 32,
    isNegativeOutcome ? 0 : isPositiveOutcome ? 65 : 96
  );
  doc.text(
    isTerminated
      ? `ATTEMPT TERMINATED (${result.terminationReason || 'Monitoring limit exceeded'})`
      : passFailEnabled
      ? `FINAL DECLARATION: ${result.passed ? 'PASS' : 'FAIL'} (${Number(result.percentage).toFixed(2)}%)`
      : `RECORDED SCORE: ${result.obtainedMarks ?? '—'} / ${result.maxMarks ?? '—'} (${
          result.percentage !== null && result.percentage !== undefined
            ? `${Number(result.percentage).toFixed(2)}%`
            : '—'
        })`,
    pageWidth / 2,
    finalY + 10,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 108, 120);
  doc.line(margin, 258, pageWidth - margin, 258);
  doc.text(`Result ID: ${result.id}   |   Generated On: ${formatDateTime(new Date().toISOString())}`, margin, 265);
  doc.text(
    'Academic Project Prototype — This document is generated from prototype frontend data and is not an official TCE transcript.',
    margin,
    271
  );

  const safeReg = formatRegisterNumber(result.registerNumber).replace(/\s+/g, '_');
  doc.save(`TCE_Result_${safeReg}_${result.examId}.pdf`);
}

/**
 * Generates an A4 Landscape complete exam-wise result report PDF containing ALL students
 * who attended an examination, with summary metrics and repeating table headers across pages.
 */
export async function generateCompleteExamResultsPDF({ exam, examResults }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const emblemDataUrl = await loadImageAsDataURL(tceEmblemUrl);

  const totalStudents = examResults.length;
  const submittedStudents = examResults.filter((r) => r.attemptStatus !== 'TERMINATED').length;
  const terminatedStudents = examResults.filter((r) => r.attemptStatus === 'TERMINATED').length;
  const passFailEnabled = Boolean(exam?.passFailEnabled);
  const passCount = passFailEnabled
    ? examResults.filter((r) => r.attemptStatus !== 'TERMINATED' && r.passed === true).length
    : 0;
  const failCount = passFailEnabled ? totalStudents - passCount : 0;

  const marksArray = examResults.map((r) => Number(r.obtainedMarks || 0));
  const avgMarks =
    totalStudents > 0
      ? (marksArray.reduce((a, b) => a + b, 0) / totalStudents).toFixed(2)
      : '0.00';
  const highestMarks = totalStudents > 0 ? Math.max(...marksArray) : 0;
  const lowestMarks = totalStudents > 0 ? Math.min(...marksArray) : 0;

  const drawHeader = () => {
    if (emblemDataUrl) {
      doc.addImage(emblemDataUrl, 'PNG', margin, 10, 16, 14);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(129, 1, 0);
    doc.text('THIAGARAJAR COLLEGE OF ENGINEERING, MADURAI - 625 015', margin + 20, 15);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 32, 96);
    doc.text('ONLINE EXAMINATION RESULT REPORT (ACADEMIC PROTOTYPE)', margin + 20, 21);

    doc.setDrawColor(129, 1, 0);
    doc.setLineWidth(0.5);
    doc.line(margin, 26, pageWidth - margin, 26);
  };

  drawHeader();

  // Exam Metadata & Summary Strip
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(220, 223, 228);
  doc.rect(margin, 30, pageWidth - margin * 2, 22, 'FD');

  doc.setFontSize(8.5);
  doc.setTextColor(31, 36, 45);
  doc.setFont('helvetica', 'bold');
  doc.text(`Examination Name: ${exam.title}`, margin + 3, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(`Subject: ${exam.subject}`, margin + 3, 42);
  doc.text(`Exam Date: ${formatDateShort(exam.examDate)}`, margin + 3, 48);

  doc.text(`Maximum Marks: ${exam.totalMarks}`, 145, 36);
  doc.text(`Total Students: ${totalStudents}`, 145, 42);
  doc.text(`Submitted Students: ${submittedStudents}`, 145, 48);

  doc.text(`Terminated Students: ${terminatedStudents}`, 205, 36);
  doc.text(
    passFailEnabled
      ? `Pass Count: ${passCount}   |   Fail Count: ${failCount}`
      : 'Pass/Fail Evaluation: Disabled',
    205,
    42
  );
  doc.text(
    `Avg: ${avgMarks}   |   High: ${highestMarks}   |   Low: ${lowestMarks}`,
    205,
    48
  );

  // Student-wise Table with repeating headers and pagination
  const tableHead = passFailEnabled
    ? [
        [
          'S.No',
          'Register Number',
          'Student Name',
          'Email',
          'Correct',
          'Wrong',
          'Unanswered',
          'Marks',
          'Percentage',
          'Result',
          'Attempt Status',
        ],
      ]
    : [
        [
          'S.No',
          'Register Number',
          'Student Name',
          'Email',
          'Correct',
          'Wrong',
          'Unanswered',
          'Marks',
          'Percentage',
          'Attempt Status',
        ],
      ];

  const tableRows = examResults.map((r, idx) => {
    const base = [
      idx + 1,
      formatRegisterNumber(r.registerNumber),
      r.studentName,
      r.email,
      r.correctAnswers ?? '—',
      r.wrongAnswers ?? '—',
      r.unansweredQuestions ?? '—',
      r.obtainedMarks !== null && r.obtainedMarks !== undefined
        ? `${r.obtainedMarks} / ${r.maxMarks}`
        : '—',
      r.percentage !== null && r.percentage !== undefined
        ? `${Number(r.percentage).toFixed(2)}%`
        : '—',
    ];
    if (passFailEnabled) {
      base.push(
        r.attemptStatus === 'TERMINATED'
          ? 'FAIL'
          : r.passed === true
          ? 'PASS'
          : r.passed === false
          ? 'FAIL'
          : '—'
      );
    }
    base.push(r.attemptStatus || 'SUBMITTED');
    return base;
  });

  const statusColumnIndex = passFailEnabled ? 10 : 9;
  const colStyles = passFailEnabled
    ? {
        0: { halign: 'center', cellWidth: 11 },
        1: { cellWidth: 24 },
        2: { cellWidth: 38 },
        3: { cellWidth: 54 },
        4: { halign: 'center', cellWidth: 16 },
        5: { halign: 'center', cellWidth: 15 },
        6: { halign: 'center', cellWidth: 20 },
        7: { halign: 'center', cellWidth: 20 },
        8: { halign: 'center', cellWidth: 20 },
        9: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
        10: { halign: 'center', cellWidth: 26, fontStyle: 'bold' },
      }
    : {
        0: { halign: 'center', cellWidth: 12 },
        1: { cellWidth: 26 },
        2: { cellWidth: 42 },
        3: { cellWidth: 58 },
        4: { halign: 'center', cellWidth: 17 },
        5: { halign: 'center', cellWidth: 16 },
        6: { halign: 'center', cellWidth: 21 },
        7: { halign: 'center', cellWidth: 22 },
        8: { halign: 'center', cellWidth: 22 },
        9: { halign: 'center', cellWidth: 28, fontStyle: 'bold' },
      };

  autoTable(doc, {
    startY: 56,
    margin: { left: margin, right: margin, top: 30, bottom: 18 },
    head: tableHead,
    body: tableRows,
    showHead: 'everyPage',
    headStyles: {
      fillColor: [0, 32, 96],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7.8,
      textColor: [31, 36, 45],
    },
    alternateRowStyles: {
      fillColor: [248, 249, 250],
    },
    columnStyles: colStyles,
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === statusColumnIndex) {
        if (data.cell.raw === 'TERMINATED') {
          data.cell.styles.textColor = [129, 1, 0];
        } else {
          data.cell.styles.textColor = [27, 110, 65];
        }
      }
    },
    didDrawPage() {
      drawHeader();
      const pageCount = doc.internal.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(110, 115, 125);
      doc.text(
        `Academic Project Prototype — TCE Online Examination System   |   Generated: ${formatDateTime(new Date().toISOString())}`,
        margin,
        pageHeight - 8
      );
      doc.text(
        `Page ${doc.internal.getCurrentPageInfo().pageNumber} of ${pageCount}`,
        pageWidth - margin,
        pageHeight - 8,
        { align: 'right' }
      );
    },
  });

  doc.save(`TCE_Complete_Results_${exam.code || exam.id}.pdf`);
}
