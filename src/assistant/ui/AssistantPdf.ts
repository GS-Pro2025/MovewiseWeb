import type { AssistantBlock, AssistantChartBlock } from '../domain/AssistantModels';
import { chartRows, isValidChart, safeFileName } from './assistantUtils';

export interface AssistantPdfOptions {
  title: string;
  locale: string;
  /** Contenedor DOM donde están renderizados los bloques (para capturar gráficos como imagen). */
  container: HTMLElement | null;
  kpiLabel: string;
}

const NAVY: [number, number, number] = [11, 40, 99];

/** SVG de recharts -> PNG (dataURL). Devuelve null si no se puede. */
async function chartToPng(container: HTMLElement | null, index: number) {
  const svg = container?.querySelector<SVGSVGElement>(`[data-chart-index="${index}"] svg.recharts-surface`);
  if (!svg) return null;
  try {
    const rect = svg.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (!width || !height) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const xml = new XMLSerializer().serializeToString(clone);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('svg'));
        img.src = url;
      });
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { dataUrl: canvas.toDataURL('image/png'), width, height };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function chartFallbackTable(block: AssistantChartBlock) {
  const rows = chartRows(block);
  return {
    head: [[block.x_key, ...block.series.map((s) => s.label || s.key)]],
    body: rows.map((r) => [String(r[block.x_key] ?? ''), ...block.series.map((s) => String(r[s.key] ?? ''))]),
  };
}

export async function exportAssistantPdf(blocks: AssistantBlock[], opts: AssistantPdfOptions) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentW = pageW - margin * 2;
  let y = margin;

  const lastY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  const ensure = (h: number) => {
    if (y + h > pageH - margin) {
      doc.addPage();
      y = margin;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...NAVY);
  const titleLines = doc.splitTextToSize(opts.title, contentW) as string[];
  doc.text(titleLines, margin, y + 14);
  y += titleLines.length * 20 + 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(new Date().toLocaleString(opts.locale), margin, y + 6);
  y += 24;
  doc.setTextColor(30);

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.type === 'text') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(block.content, contentW) as string[];
      for (const line of lines) {
        ensure(14);
        doc.text(line, margin, y + 10);
        y += 14;
      }
      y += 8;
    } else if (block.type === 'kpi') {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [[opts.kpiLabel, '']],
        body: block.items.map((it) => [it.label, String(it.value)]),
        styles: { fontSize: 9 },
        headStyles: { fillColor: NAVY },
        columnStyles: { 1: { halign: 'right' } },
      });
      y = lastY() + 14;
    } else if (block.type === 'table') {
      if (block.title) {
        ensure(24);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(block.title, margin, y + 10);
        y += 16;
      }
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [block.columns.map(String)],
        body: block.rows.map((r) => r.map((c) => String(c))),
        styles: { fontSize: 8 },
        headStyles: { fillColor: NAVY },
      });
      y = lastY() + 14;
    } else if (block.type === 'chart') {
      if (block.title) {
        ensure(24);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(block.title, margin, y + 10);
        y += 16;
      }
      const img = isValidChart(block) ? await chartToPng(opts.container, i) : null;
      if (img) {
        const w = Math.min(contentW, img.width);
        const h = (img.height / img.width) * w;
        ensure(h);
        doc.addImage(img.dataUrl, 'PNG', margin, y, w, h);
        y += h + 14;
      } else if (isValidChart(block)) {
        const t = chartFallbackTable(block);
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          head: t.head,
          body: t.body,
          styles: { fontSize: 8 },
          headStyles: { fillColor: NAVY },
        });
        y = lastY() + 14;
      }
    }
  }

  doc.save(`${safeFileName(opts.title)}.pdf`);
}
