import * as XLSX from 'xlsx-js-style';

const HEADER_STYLE = {
  fill: { patternType: 'solid', fgColor: { rgb: '000000' } },
  font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
  alignment: { horizontal: 'left', vertical: 'center', wrapText: false },
  border: {
    top: { style: 'thin', color: { rgb: 'CCCCCC' } },
    bottom: { style: 'thin', color: { rgb: 'CCCCCC' } },
    left: { style: 'thin', color: { rgb: 'CCCCCC' } },
    right: { style: 'thin', color: { rgb: 'CCCCCC' } },
  },
};

export const applyBlackHeaderRow = (worksheet, columnCount) => {
  for (let col = 0; col < columnCount; col += 1) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: col });
    if (worksheet[cellRef]) {
      worksheet[cellRef].s = HEADER_STYLE;
    }
  }
};

export { XLSX };
