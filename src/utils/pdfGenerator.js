import { jsPDF } from 'jspdf';
import logoImg from '../assets/logo.png';
import { getScopedOfficeName, isOfficeClearedForStudent } from './helpers';

const loadImageAsBase64 = (url) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        console.error("Canvas conversion failed:", err);
        resolve(null);
      }
    };
    img.onerror = (err) => {
      console.error("Image loading failed:", err);
      resolve(null);
    };
    img.src = url;
  });
};

const fitText = (doc, text, maxWidth) => {
  const str = String(text || '—');
  if (doc.getTextWidth(str) <= maxWidth) return str;
  let trimmed = str;
  while (trimmed.length > 3 && doc.getTextWidth(`${trimmed}…`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
};

export const generateClearancePDF = async (
  student,
  studentDeptName,
  studentYearLevel,
  clearances = {},
  effectiveOffices = [],
  studentDeptCode = ''
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const studentName = student?.name || (student?.firstname ? `${student.firstname} ${student.lastname}` : '—');
  const studentId = student?.id || '—';
  const studentCourse = student?.course || '—';
  const resolvedDeptCode = studentDeptCode || (studentDeptName !== '—' ? studentDeptName : '');
  const logoBase64 = await loadImageAsBase64(logoImg);

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  // Build dynamic list of offices: prefer live effectiveOffices passed from StudentDashboard;
  // fallback to clearance keys if called without effectiveOffices.
  const officesList = Array.isArray(effectiveOffices) && effectiveOffices.length > 0
    ? effectiveOffices
    : Object.keys(clearances || {});

  const checkOfficeCleared = (officeName) => {
    if (!clearances) return false;
    if (isOfficeClearedForStudent(clearances, officeName, resolvedDeptCode)) return true;
    if (Object.keys(clearances).some(k => k.endsWith(` ${officeName}`) && clearances[k] === 'Cleared')) {
      return true;
    }
    return false;
  };

  const clearedCount = officesList.filter(o => checkOfficeCleared(o)).length;
  const totalCount = officesList.length;
  const isFullyCleared = totalCount > 0 && clearedCount === totalCount;

  // Classic pure monochrome print palette (ONLY the school logo has color)
  const BLACK = [0, 0, 0];
  const DARK = [25, 25, 25];
  const GRAY = [110, 110, 110];

  const drawOfficeCell = (label, isCleared, x, y, colWidth) => {
    doc.setFont("times", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...BLACK);

    // Reserve at least 20mm for the signature line
    const maxLabelWidth = colWidth - 21;
    const cleanLabel = `${fitText(doc, label, maxLabelWidth)}:`;
    doc.text(cleanLabel, x, y);

    const labelWidth = doc.getTextWidth(cleanLabel);
    const lineStartX = x + labelWidth + 1.5;
    const lineEndX = x + colWidth;

    // Crisp black signature line
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.25);
    doc.line(lineStartX, y + 0.6, lineEndX, y + 0.6);

    // If cleared: bold black CLEARED centered cleanly above the line (nothing below the line)
    if (isCleared) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...BLACK);
      const centerX = lineStartX + (lineEndX - lineStartX) / 2;
      doc.text("CLEARED", centerX, y - 0.4, { align: 'center' });
    }
    // If not cleared: leave signature line completely blank for physical pen signing
  };

  const drawCopy = (yOffset, copyLabel) => {
    const left = 14;
    const width = 182;
    const right = left + width;

    // 1. Color School Crest Logo
    if (logoBase64) {
      doc.addImage(logoBase64, 'PNG', left, yOffset, 15.5, 15.5);
    } else {
      doc.setDrawColor(...BLACK);
      doc.setLineWidth(0.35);
      doc.circle(left + 7.75, yOffset + 7.75, 7.75, 'S');
    }

    // 2. Institution Header Texts (Crisp Black)
    doc.setFont("times", "bold");
    doc.setFontSize(14.5);
    doc.setTextColor(...BLACK);
    doc.text("SAINT VINCENT'S COLLEGE INCORPORATED", left + 18.5, yOffset + 4.8);

    doc.setFont("times", "italic");
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK);
    doc.text("Office of Student Affairs", left + 18.5, yOffset + 9.4);

    doc.setFont("times", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(...DARK);
    doc.text("Padre Ramon Street, Estaka, Dipolog City", left + 18.5, yOffset + 13.5);

    // 3. Semester Selector (Top Right)
    const semX = right - 32;
    doc.setFont("times", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(...BLACK);
    doc.text("Please Check:", semX, yOffset + 4);

    doc.setFont("times", "normal");
    doc.setFontSize(8.5);
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.28);
    doc.rect(semX, yOffset + 6.2, 2.6, 2.6);
    doc.text("1st Semester", semX + 4.2, yOffset + 8.4);

    doc.rect(semX, yOffset + 10.6, 2.6, 2.6);
    doc.text("2nd Semester", semX + 4.2, yOffset + 12.8);

    // 4. Crisp double-rule header divider
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.5);
    doc.line(left, yOffset + 17.8, right, yOffset + 17.8);
    doc.setLineWidth(0.15);
    doc.line(left, yOffset + 18.7, right, yOffset + 18.7);

    // 5. Date & Copy Label row
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...BLACK);
    doc.text("Date:", left, yOffset + 24.5);
    doc.setFont("times", "normal");
    doc.setFontSize(9.2);
    doc.text(todayFormatted, left + 11.5, yOffset + 24.2);
    doc.setLineWidth(0.25);
    doc.line(left + 10, yOffset + 25.1, left + 56, yOffset + 25.1);

    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...DARK);
    doc.text(copyLabel, right, yOffset + 24.5, { align: 'right' });

    // 6. Student Info Row (properly spaced — zero overlap)
    const infoY = yOffset + 31.5;

    // Student Name
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...BLACK);
    doc.text("Student Name:", left, infoY);
    doc.setLineWidth(0.25);
    doc.line(left + 23.5, infoY + 0.7, left + 96, infoY + 0.7);
    doc.setFont("times", "bold");
    doc.setFontSize(10.2);
    doc.text(fitText(doc, studentName, 70), left + 25, infoY - 0.1);

    // Department
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.text("Department:", left + 99, infoY);
    doc.line(left + 118.5, infoY + 0.7, left + 143, infoY + 0.7);
    doc.setFont("times", "bold");
    doc.setFontSize(10);
    doc.text(fitText(doc, studentDeptName || '—', 23), left + 120, infoY - 0.1);

    // Year Level
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.text("Year Level:", left + 146, infoY);
    doc.line(left + 164, infoY + 0.7, right, infoY + 0.7);
    doc.setFont("times", "bold");
    doc.setFontSize(9.8);
    doc.text(fitText(doc, studentYearLevel || '—', 17), left + 165.2, infoY - 0.1);

    // 7. Certification Statement
    const certY = yOffset + 38.5;
    let curX = left;
    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...BLACK);
    doc.text("THIS IS TO CERTIFY", curX, certY);
    curX += doc.getTextWidth("THIS IS TO CERTIFY ");

    doc.setFont("times", "normal");
    doc.text("that the name of the student indicated here has ", curX, certY);
    curX += doc.getTextWidth("that the name of the student indicated here has ");

    doc.setFont("times", "bold");
    doc.text("NO FINANCIAL", curX, certY);
    curX += doc.getTextWidth("NO FINANCIAL ");

    doc.setFont("times", "normal");
    doc.text("or ", curX, certY);
    curX += doc.getTextWidth("or ");

    doc.setFont("times", "bold");
    doc.text("PROPERTY", curX, certY);

    doc.text("ACCOUNTABILITY", left, certY + 4.8);
    const accWidth = doc.getTextWidth("ACCOUNTABILITY ");
    doc.setFont("times", "normal");
    doc.text("in his/her Department and the School.", left + accWidth, certY + 4.8);

    // 8. Please secure Approval
    doc.setFont("times", "italic");
    doc.setFontSize(8.8);
    doc.setTextColor(...DARK);
    doc.text("Please secure Approval", left, certY + 10);

    // 9. Dynamic 3-Column Inline Offices Grid
    const gridTop = certY + 16.5;
    const gridBottom = yOffset + 126;
    const availableH = gridBottom - gridTop;

    const cols = 3;
    const rows = Math.max(1, Math.ceil(officesList.length / cols));
    const colGap = 5.5;
    const colWidth = (width - colGap * (cols - 1)) / cols;
    const rowStep = Math.min(10.5, Math.max(7.2, availableH / rows));

    officesList.forEach((office, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cellX = left + col * (colWidth + colGap);
      const cellY = gridTop + row * rowStep;
      const cleared = checkOfficeCleared(office);
      const displayLabel = getScopedOfficeName(office, resolvedDeptCode);
      drawOfficeCell(displayLabel, cleared, cellX, cellY, colWidth);
    });

    if (officesList.length === 0) {
      doc.setFont("times", "italic");
      doc.setFontSize(9);
      doc.setTextColor(...GRAY);
      doc.text("No clearance offices assigned.", left + width / 2, gridTop + 20, { align: 'center' });
    }

    // Subtle bottom rule
    doc.setDrawColor(195, 195, 195);
    doc.setLineWidth(0.2);
    doc.line(left, yOffset + 129, right, yOffset + 129);
  };

  // Top Copy: Student Copy
  drawCopy(9, "STUDENT COPY");

  // Dashed Cut Line Divider
  const dividerY = 146;
  doc.setDrawColor(140, 140, 140);
  doc.setLineWidth(0.3);
  for (let x = 14; x < 196; x += 3.5) {
    doc.line(x, dividerY, Math.min(x + 2, 196), dividerY);
  }
  doc.setFillColor(255, 255, 255);
  doc.rect(71, dividerY - 2.3, 68, 4.6, 'F');
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);
  doc.text("Cut Here — Student Copy & School Copy", 105, dividerY + 0.8, { align: "center" });

  // Bottom Copy: School Copy
  drawCopy(153, "SCHOOL COPY");

  // Bottom subtle footer
  doc.setFont("times", "italic");
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);
  doc.text(`SVCI Online Clearance Portal  |  Ref: ${studentId}  |  Generated ${todayFormatted}`, 105, 290, { align: "center" });

  // Save the PDF
  const cleanName = studentName.replace(/\s+/g, '_');
  doc.save(`Clearance_Form_${cleanName}.pdf`);
};
