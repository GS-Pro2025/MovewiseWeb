import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import XLSX from 'xlsx-js-style';
import type { OtherTransactionsReport } from '../../data/OtherTransactionsReportRepository';
import { drawPdfHeader, excelHeaderRows, styleExcelHeader, type ExportCompany } from '../../../utils/export/companyHeader';

export type { ExportCompany };

export const formatUSD = (v: string | number | null | undefined): string =>
  '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function fmtDate(s: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
  }
  return s;
}

export interface ExportLabels {
  reportTitle: string;
  license: string;
  metric: string;
  value: string;
  period: string;
  weekly: string;
  biweekly: string;
  monthly: string;
  dateRange: string;
  totalOther: string;
  workedDays: string;
  fixedPerDay: string;
  count: string;
  category: string;
  total: string;
  perDay: string;
  date: string;
  description: string;
  amount: string;
  categories: string;
  transactions: string;
  summary: string;
}

function summaryRows(r: OtherTransactionsReport, L: ExportLabels): string[][] {
  return [
    [L.period, r.period === 'weekly' ? L.weekly : r.period === 'biweekly' ? L.biweekly : L.monthly],
    [L.dateRange, `${fmtDate(r.start_date)} - ${fmtDate(r.end_date)}`],
    [L.totalOther, formatUSD(r.total)],
    [L.workedDays, String(r.worked_days)],
    [L.fixedPerDay, r.fixed_cost_per_day == null ? '-' : formatUSD(r.fixed_cost_per_day)],
    [L.count, String(r.transactions.length)],
  ];
}

const catHead = (L: ExportLabels) => [L.category, L.count, L.total, '%', L.perDay];
const catBody = (r: OtherTransactionsReport) =>
  r.categories.map((c) => [
    c.category,
    String(c.count),
    formatUSD(c.total),
    `${Number(c.percentage).toFixed(1)}%`,
    c.per_day == null ? '-' : formatUSD(c.per_day),
  ]);
const txHead = (L: ExportLabels) => [L.date, L.description, L.category, L.amount];
const txBody = (r: OtherTransactionsReport) =>
  r.transactions.map((t) => [fmtDate(t.date), t.description, t.category, formatUSD(t.amount)]);

export function exportOtherTransactionsToExcel(
  r: OtherTransactionsReport,
  filename: string,
  L: ExportLabels,
  company: ExportCompany | null,
): void {
  const wb = XLSX.utils.book_new();
  const header = excelHeaderRows(company, L.reportTitle, { license: L.license });
  const ws1 = XLSX.utils.aoa_to_sheet([...header, [L.metric, L.value], ...summaryRows(r, L)]);
  styleExcelHeader(ws1, company, L.reportTitle, { license: L.license });
  ws1['!cols'] = [{ wch: 24 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws1, L.summary.slice(0, 31));
  const ws2 = XLSX.utils.aoa_to_sheet([catHead(L), ...catBody(r)]);
  ws2['!cols'] = [{ wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 8 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws2, L.categories.slice(0, 31));
  const ws3 = XLSX.utils.aoa_to_sheet([txHead(L), ...txBody(r)]);
  ws3['!cols'] = [{ wch: 12 }, { wch: 50 }, { wch: 24 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws3, L.transactions.slice(0, 31));
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportOtherTransactionsToPDF(
  r: OtherTransactionsReport,
  filename: string,
  L: ExportLabels,
  company: ExportCompany | null,
): void {
  const doc = new jsPDF();
  const startY = drawPdfHeader(doc, company, L.reportTitle, `${fmtDate(r.start_date)} - ${fmtDate(r.end_date)}`, L.license);

  const headStyles = { fillColor: [11, 40, 99] as [number, number, number], fontStyle: 'bold' as const };
  const alt = { fillColor: [245, 247, 250] as [number, number, number] };

  autoTable(doc, {
    startY: startY + 0,
    head: [[L.metric, L.value]],
    body: summaryRows(r, L),
    styles: { fontSize: 9 },
    headStyles,
    alternateRowStyles: alt,
  });
  autoTable(doc, {
    head: [catHead(L)],
    body: catBody(r),
    styles: { fontSize: 8 },
    headStyles,
    alternateRowStyles: alt,
    margin: { top: 10 },
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8,
  });
  autoTable(doc, {
    head: [txHead(L)],
    body: txBody(r),
    styles: { fontSize: 7, overflow: 'linebreak' },
    headStyles,
    alternateRowStyles: alt,
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8,
  });
  doc.save(`${filename}.pdf`);
}
