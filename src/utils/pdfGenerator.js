import { jsPDF } from 'jspdf';
import logoImg from '../assets/logo.png';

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

export const generateClearancePDF = async (student, studentDeptName, studentYearLevel, clearances) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const studentName = student?.name || (student?.firstname ? `${student.firstname} ${student.lastname}` : '—');
  const logoBase64 = await loadImageAsBase64(logoImg);

  const isCleared = (officeName) => {
    if (!clearances) return false;
    if (clearances[officeName] === 'Cleared') return true;
    if (Object.keys(clearances).some(k => k.endsWith(` ${officeName}`) && clearances[k] === 'Cleared')) {
      return true;
    }
    if (officeName === 'Dept. Treasurer') {
      return Object.keys(clearances).some(k => (k.endsWith(' Treasurer') || k.endsWith(' Dept. Treasurer')) && clearances[k] === 'Cleared');
    }
    if (officeName === 'Dept. Governor') {
      return Object.keys(clearances).some(k => (k.endsWith(' Governor') || k.endsWith(' Dept. Governor')) && clearances[k] === 'Cleared');
    }
    if (officeName === 'Dept. Adviser') {
      return Object.keys(clearances).some(k => (k.endsWith(' Adviser') || k.endsWith(' Dept. Adviser')) && clearances[k] === 'Cleared');
    }
    if (officeName === "Dean's Office") {
      return Object.keys(clearances).some(k => (k.endsWith(' Dean') || k.endsWith(" Dean's Office") || k.endsWith(' Department Dean') || k.endsWith(' Dept. Dean')) && clearances[k] === 'Cleared');
    }
    if (officeName === 'Sao' || officeName === 'SAO') {
      return clearances['SAO'] === 'Cleared' || clearances['Sao'] === 'Cleared';
    }
    return false;
  };

  const drawOfficeCell = (label, keyName, x, y) => {
    const status = isCleared(keyName);
    
    // Label
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.text(`${label}:`, x, y);
    
    const labelWidth = doc.getTextWidth(`${label}:`);
    const lineStartX = x + labelWidth + 1;
    // Spans longer for Accounting Office to prevent overlap as Col 3 is blank
    const lineEndX = label.includes("Accounting Office") ? x + 72 : x + 53;
    
    // Underline
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(lineStartX, y + 0.5, lineEndX, y + 0.5);
    
    if (status) {
      // Clean signature-like text above line
      doc.setFont("times", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(9, 43, 156); // Clean blue ink signature
      const sigText = "Cleared";
      const sigWidth = doc.getTextWidth(sigText);
      const sigX = lineStartX + (lineEndX - lineStartX - sigWidth) / 2;
      doc.text(sigText, sigX, y - 0.5);

      // Status badge under line
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.setTextColor(16, 124, 65); // Emerald Green
      const statusText = "CLEARED";
      const textWidth = doc.getTextWidth(statusText);
      const textX = lineStartX + (lineEndX - lineStartX - textWidth) / 2;
      doc.text(statusText, textX, y + 3.0);
    } else {
      // Leave signature line completely blank for physical signing
      
      // Status badge under line (subtle and clean)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.setTextColor(120, 120, 120); // Medium gray
      const statusText = "NOT CLEARED";
      const textWidth = doc.getTextWidth(statusText);
      const textX = lineStartX + (lineEndX - lineStartX - textWidth) / 2;
      doc.text(statusText, textX, y + 3.0);
    }
  };

  const drawCopy = (yOffset) => {
    // 1. Logo
    if (logoBase64) {
      doc.addImage(logoBase64, 'PNG', 15, yOffset, 15, 15);
    } else {
      // Draw placeholder circle logo
      doc.setDrawColor(0, 0, 0);
      doc.circle(22.5, yOffset + 7.5, 7.5, 'S');
    }

    // 2. Header Texts
    doc.setFont("times", "bold");
    doc.setFontSize(15);
    doc.setTextColor(0, 0, 0);
    doc.text("ST. VINCENT COLLEGE INCORPORATED", 34, yOffset + 4.5);
    
    doc.setFont("times", "italic");
    doc.setFontSize(9);
    doc.text("Office of the Students Affair", 34, yOffset + 9);
    
    doc.setFont("times", "normal");
    doc.setFontSize(8);
    doc.text("Padre Ramon Street, Estaka, Dipolog City", 34, yOffset + 13);

    // 3. Semester Selector (Top Right)
    doc.setFont("times", "bold");
    doc.setFontSize(9);
    doc.text("Please Check:", 165, yOffset + 4);
    
    doc.setFont("times", "normal");
    doc.setFontSize(8.5);
    doc.rect(165, yOffset + 6, 2.5, 2.5); // Checkbox 1
    doc.text("1st Semester", 169.5, yOffset + 8.2);
    
    doc.rect(165, yOffset + 10.5, 2.5, 2.5); // Checkbox 2
    doc.text("2nd Semester", 169.5, yOffset + 12.7);

    // 4. Header divider
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.line(15, yOffset + 18, 195, yOffset + 18);

    // 5. Date field
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("Date:", 15, yOffset + 24);
    doc.setLineWidth(0.25);
    doc.line(25, yOffset + 24.5, 75, yOffset + 24.5);

    // 6. Student Info fields
    // Name
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("Student Name:", 15, yOffset + 31);
    doc.line(39, yOffset + 31.5, 115, yOffset + 31.5);
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.text(studentName, 41, yOffset + 30.5);

    // Department
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("Department:", 117, yOffset + 31);
    doc.line(136, yOffset + 31.5, 163, yOffset + 31.5);
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.text(studentDeptName, 138, yOffset + 30.5);

    // Year Level
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("Year Level:", 165, yOffset + 31);
    doc.line(181, yOffset + 31.5, 195, yOffset + 31.5);
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.text(studentYearLevel, 182, yOffset + 30.5);

    // 7. Certification Text
    let currentX = 15;
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("THIS IS TO CERTIFY", currentX, yOffset + 38);
    currentX += doc.getTextWidth("THIS IS TO CERTIFY ");
    
    doc.setFont("times", "normal");
    doc.text("that the name of the student indicated here has ", currentX, yOffset + 38);
    currentX += doc.getTextWidth("that the name of the student indicated here has ");
    
    doc.setFont("times", "bold");
    doc.text("NO FINANCIAL", currentX, yOffset + 38);
    currentX += doc.getTextWidth("NO FINANCIAL ");
    
    doc.setFont("times", "normal");
    doc.text("or ", currentX, yOffset + 38);
    currentX += doc.getTextWidth("or ");
    
    doc.setFont("times", "bold");
    doc.text("PROPER", currentX, yOffset + 38);
    
    // Line 2
    doc.text("ACCOUNTABILITY", 15, yOffset + 43);
    const accWidth = doc.getTextWidth("ACCOUNTABILITY ");
    
    doc.setFont("times", "normal");
    doc.text("in his/her Department and the School.", 15 + accWidth, yOffset + 43);

    // 8. Secure approval text
    doc.setFont("times", "italic");
    doc.setFontSize(9);
    doc.text("Please secure Approval", 15, yOffset + 48);

    // 9. Offices Grid
    // Col 1 (X = 15)
    drawOfficeCell("Dept. Treasurer", "Dept. Treasurer", 15, yOffset + 54);
    drawOfficeCell("SSG Treasurer", "SSG Treasurer", 15, yOffset + 64.5);
    drawOfficeCell("Campus Ministry", "Campus Ministry", 15, yOffset + 75);
    drawOfficeCell("Supply Office", "Supply Office", 15, yOffset + 85.5);
    drawOfficeCell("Alumni Office", "Alumni Office", 15, yOffset + 96);
    const isFirstYear = (studentYearLevel || '').trim().toLowerCase().includes('1st') || (studentYearLevel || '').trim() === '1';
    if (isFirstYear) {
      drawOfficeCell("ROTC/CWTS", "ROTC/CWTS", 15, yOffset + 106.5);
    }
    drawOfficeCell("School Registrar", "School Registrar", 15, yOffset + 117);

    // Col 2 (X = 75)
    drawOfficeCell("Dept. Governor", "Dept. Governor", 75, yOffset + 54);
    drawOfficeCell("SSG President", "SSG President", 75, yOffset + 64.5);
    drawOfficeCell("School Library", "School Library", 75, yOffset + 75);
    drawOfficeCell("School Clinic", "School Clinic", 75, yOffset + 85.5);
    drawOfficeCell("Sao", "SAO", 75, yOffset + 96);
    drawOfficeCell("Canteen/Cafeteria", "Canteen/Cafeteria", 75, yOffset + 106.5);
    drawOfficeCell("Accounting Office (last to sign)", "Accounting Office", 75, yOffset + 117);

    // Col 3 (X = 135)
    drawOfficeCell("Dept. Adviser", "Dept. Adviser", 135, yOffset + 54);
    drawOfficeCell("SSG Adviser", "SSG Adviser", 135, yOffset + 64.5);
    drawOfficeCell("Guidance Office", "Guidance Office", 135, yOffset + 75);
    drawOfficeCell("School Publication", "School Publication", 135, yOffset + 85.5);
    drawOfficeCell("Research Office", "Research Office", 135, yOffset + 96);
    drawOfficeCell("Dean's Office", "Dean's Office", 135, yOffset + 106.5);
    
    // Bottom border to box the copy cleanly
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.15);
    doc.line(15, yOffset + 124, 195, yOffset + 124);
  };

  // Draw Copy 1 (Top)
  drawCopy(10);

  // Draw Page Divider
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.35);
  for (let x = 15; x < 195; x += 3) {
    doc.line(x, 145, x + 1.5, 145);
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text("--- Cut Here - Student Copy & School Copy ---", 105, 144.2, { align: "center" });

  // Draw Copy 2 (Bottom)
  drawCopy(152);

  // Bottom watermark
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(150, 150, 150);
  doc.text("Generated by SVCI Clearance Portal. Official digital copy.", 105, 285, { align: "center" });

  // Save the PDF
  const cleanName = studentName.replace(/\s+/g, '_');
  doc.save(`Clearance_Form_${cleanName}.pdf`);
};
