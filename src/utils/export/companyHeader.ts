import { useEffect, useState } from 'react';
import type jsPDF from 'jspdf';
import i18n from '../../i18n';
import { getMyCompany } from '../../myCompanyPage/repository/CompanyRepository';

export interface ExportCompany {
  name: string;
  address?: string | null;
  zip_code?: string | null;
  license_number?: string | null;
  logoDataUrl?: string | null;
}

const BACKEND_ORIGIN = (import.meta.env.VITE_URL_BASE || 'http://127.0.0.1:8000').replace(/\/+$/, '');

async function logoToDataUrl(url: string): Promise<string> {
  const abs = /^(https?:|data:)/i.test(url) ? url : `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
  const res = await fetch(abs);
  if (!res.ok) throw new Error('logo');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

let cached: Promise<ExportCompany | null> | null = null;

/** Drops the cached company so the next load refetches (e.g. after editing the company profile). */
export function invalidateExportCompany(): void {
  cached = null;
}

/** Loads company data + logo as data URL. Memoized; never throws (resolves null on failure). */
export function loadExportCompany(): Promise<ExportCompany | null> {
  if (cached) return cached;
  const p = (async (): Promise<ExportCompany | null> => {
    try {
      const res = await getMyCompany();
      if (!res.success || !res.data) return null;
      const d = res.data;
      const company: ExportCompany = {
        name: d.name,
        address: d.address,
        zip_code: d.zip_code,
        license_number: d.license_number,
        logoDataUrl: null,
      };
      if (d.logo_url) {
        try {
          company.logoDataUrl = await logoToDataUrl(d.logo_url);
        } catch {
          // continue without logo
        }
      }
      return company;
    } catch {
      return null;
    }
  })();
  cached = p;
  // do not keep failed loads cached
  void p.then((v) => { if (v === null && cached === p) cached = null; });
  return p;
}

export function useExportCompany(): ExportCompany | null {
  const [company, setCompany] = useState<ExportCompany | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadExportCompany().then((c) => { if (!cancelled) setCompany(c); });
    return () => { cancelled = true; };
  }, []);
  return company;
}

export interface CompanyHeaderLines {
  name: string;
  address: string;
  license: string;
}

/** Default label "License #" / "Licencia #" (current i18n language). */
export function defaultLicenseLabel(): string {
  return i18n.t('reports.other.license', { defaultValue: 'License #' });
}

export function companyLines(c: ExportCompany | null | undefined, licenseLabel?: string): CompanyHeaderLines {
  const address = [c?.address, c?.zip_code].filter(Boolean).join(', ');
  const license = c?.license_number ? `${licenseLabel ?? defaultLicenseLabel()}: ${c.license_number}` : '';
  return { name: c?.name || 'Movewise', address, license };
}

/** Draws logo + company data + title on the current page of a jsPDF doc. Returns the Y (mm) where content can start. */
export function drawPdfHeader(
  doc: jsPDF,
  company: ExportCompany | null | undefined,
  title: string,
  subtitle?: string,
  licenseLabel?: string,
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const info = companyLines(company, licenseLabel);
  let textX = 10;
  const top = 8;
  if (company?.logoDataUrl) {
    try {
      const props = doc.getImageProperties(company.logoDataUrl);
      const h = 18;
      const w = Math.min((props.width / props.height) * h, 50);
      const fmt = /^PNG$/i.test(props.fileType) ? 'PNG' : 'JPEG';
      doc.addImage(company.logoDataUrl, fmt, 10, top, w, h);
      textX = 10 + w + 5;
    } catch {
      // continue without logo
    }
  }
  doc.setTextColor(11, 40, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(info.name, textX, top + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  let ty = top + 11;
  if (info.address) { doc.text(info.address, textX, ty); ty += 4.5; }
  if (info.license) doc.text(info.license, textX, ty);

  doc.setDrawColor(11, 40, 99);
  doc.setLineWidth(0.6);
  doc.line(10, 30, pageW - 10, 30);
  doc.setTextColor(11, 40, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, 10, 38);
  let y = 38;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.text(subtitle, 10, 43);
    y = 43;
  }
  // restore neutral defaults
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  return y + 5;
}

/** Rows (array of arrays) to put at the top of an Excel sheet: [name],[address],[license],[title],[]. */
export function excelHeaderRows(
  company: ExportCompany | null | undefined,
  title: string,
  labels?: { license?: string },
): string[][] {
  const info = companyLines(company, labels?.license);
  const rows: string[][] = [[info.name]];
  if (info.address) rows.push([info.address]);
  if (info.license) rows.push([info.license]);
  rows.push([title], []);
  return rows;
}

/** Applies bold to the company name and title rows of a sheet built with excelHeaderRows (xlsx-js-style). */
export function styleExcelHeader(
  worksheet: object,
  company: ExportCompany | null | undefined,
  title: string,
  labels?: { license?: string },
): void {
  const ws = worksheet as Record<string, { s?: unknown } | undefined>;
  const n = excelHeaderRows(company, title, labels).length;
  const bold = (ref: string, sz: number) => {
    const cell = ws[ref];
    if (cell) cell.s = { font: { bold: true, sz, color: { rgb: '0B2863' } } };
  };
  bold('A1', 14);
  bold(`A${n - 1}`, 13);
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** HTML block (inline styles) for printable reports. Pass an empty title to render only the company block. */
export function htmlHeader(
  company: ExportCompany | null | undefined,
  title: string,
  subtitle?: string,
  licenseLabel?: string,
): string {
  const info = companyLines(company, licenseLabel);
  const logo = company?.logoDataUrl && /^data:image\//i.test(company.logoDataUrl)
    ? `<img src="${escapeHtml(company.logoDataUrl)}" alt="" style="height:64px;max-width:180px;object-fit:contain;margin-right:16px;" />`
    : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;margin-bottom:16px;">
  <div style="display:flex;align-items:center;border-bottom:2px solid #0B2863;padding-bottom:10px;">
    ${logo}
    <div>
      <div style="font-size:20px;font-weight:bold;color:#0B2863;">${escapeHtml(info.name)}</div>
      ${info.address ? `<div style="font-size:12px;color:#505050;">${escapeHtml(info.address)}</div>` : ''}
      ${info.license ? `<div style="font-size:12px;color:#505050;">${escapeHtml(info.license)}</div>` : ''}
    </div>
  </div>
  ${title ? `<div style="font-size:17px;font-weight:bold;color:#0B2863;margin-top:10px;">${escapeHtml(title)}</div>` : ''}
  ${subtitle ? `<div style="font-size:12px;color:#505050;">${escapeHtml(subtitle)}</div>` : ''}
</div>`;
}
