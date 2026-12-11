import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip as MuiTooltip,
  Typography,
} from '@mui/material';
import TableChartIcon from '@mui/icons-material/TableChart';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AssistantBlock,
  AssistantHeaderBlock,
  AssistantChartBlock,
  AssistantKpiBlock,
  AssistantTableBlock,
} from '../domain/AssistantModels';
import { chartRows, findHeaderBlock, headerRangeText, isValidChart, safeFileName, sanitizeCell } from './assistantUtils';
import { excelHeaderRows, styleExcelHeader, useExportCompany, type ExportCompany } from '../../utils/export/companyHeader';
import { exportAssistantPdf } from './AssistantPdf';

const CHART_COLORS = ['#0B2863', '#2e7d32', '#ed6c02', '#9c27b0', '#0288d1', '#d32f2f', '#795548', '#00897b'];

interface TableExportCtx {
  company: ExportCompany | null;
  title: string;
  range: string;
  rangeLabel: string;
  licenseLabel: string;
}

async function exportTableToExcel(block: AssistantTableBlock, ctx: TableExportCtx) {
  const { default: XLSX } = await import('xlsx-js-style');
  const header = excelHeaderRows(ctx.company, ctx.title, { license: ctx.licenseLabel });
  const summary: string[][] = ctx.range ? [[`${ctx.rangeLabel}: ${ctx.range}`], []] : [];
  const prefix = [...header, ...summary];
  const sheet = XLSX.utils.aoa_to_sheet([
    ...prefix,
    block.columns.map((c) => sanitizeCell(c)),
    ...block.rows.map((row) => row.map(sanitizeCell)),
  ]);
  styleExcelHeader(sheet, ctx.company, ctx.title, { license: ctx.licenseLabel });
  // Fuerza tipo texto en los strings (también los que empiezan por = + - @): nunca se evalúan como fórmula.
  for (const addr of Object.keys(sheet)) {
    if (addr.startsWith('!')) continue;
    const cell = sheet[addr];
    if (typeof cell.v === 'string') {
      cell.t = 's';
      delete cell.f;
    }
  }
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Data');
  XLSX.writeFile(book, `${safeFileName(block.title || ctx.title)}.xlsx`);
}

const HeaderBlock: React.FC<{ block: AssistantHeaderBlock }> = ({ block }) => {
  const { t } = useTranslation();
  const range = headerRangeText(block);
  if (typeof block.title !== 'string') return null;
  return (
    <Box>
      <Typography variant="h6" fontWeight={700} sx={{ color: '#0B2863', wordBreak: 'break-word' }}>
        {block.title}
      </Typography>
      {range && (
        <Typography variant="body2" color="text.secondary">
          {t('assistant.range')}: {range}
        </Typography>
      )}
    </Box>
  );
};

const TableBlock: React.FC<{ block: AssistantTableBlock; ctx: TableExportCtx }> = ({ block, ctx }) => {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 1.5, overflow: 'hidden', borderRadius: 2, width: '100%' }}>
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} mb={1}>
        <Typography variant="subtitle2" fontWeight={600}>
          {block.title}
        </Typography>
        <MuiTooltip title={t('assistant.exportExcel')}>
          <IconButton
            size="small"
            aria-label={t('assistant.exportExcel')}
            onClick={() => void exportTableToExcel(block, ctx)}
            sx={{ color: 'text.secondary' }}
          >
            <TableChartIcon fontSize="small" />
          </IconButton>
        </MuiTooltip>
      </Box>
      <TableContainer sx={{ maxHeight: 420 }}>
        <Table size="small" stickyHeader sx={{ '& tbody tr:nth-of-type(even)': { bgcolor: '#f6f8fc' } }}>
          <TableHead>
            <TableRow>
              {block.columns.map((col, i) => (
                <TableCell
                  key={i}
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap', bgcolor: '#eef1f8', color: '#0B2863', borderBottom: '2px solid #d5dbea' }}
                >
                  {col}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {block.rows.map((row, r) => (
              <TableRow key={r} hover>
                {row.map((cell, c) => (
                  <TableCell key={c} align={typeof cell === 'number' ? 'right' : 'left'}>
                    {String(cell)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
};

const KpiBlock: React.FC<{ block: AssistantKpiBlock }> = ({ block }) => (
  <Box display="grid" gap={1.5} sx={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
    {block.items.map((item, i) => (
      <Paper
        key={i}
        variant="outlined"
        sx={{ p: 1.5, borderRadius: 2, borderLeft: '4px solid #0B2863', bgcolor: '#fff' }}
      >
        <Typography variant="caption" color="text.secondary" display="block" sx={{ textTransform: 'uppercase', letterSpacing: 0.4, fontSize: 11 }}>
          {item.label}
        </Typography>
        <Typography variant="h6" fontWeight={700} sx={{ color: '#0B2863', lineHeight: 1.3, wordBreak: 'break-word' }}>
          {String(item.value)}
        </Typography>
      </Paper>
    ))}
  </Box>
);

const ChartBlock: React.FC<{ block: AssistantChartBlock; index: number }> = ({ block, index }) => {
  const { t } = useTranslation();
  const valid = isValidChart(block);
  const rows = valid ? chartRows(block) : [];
  const first = block.series?.[0];
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, width: '100%' }} data-chart-index={index}>
      {block.title && (
        <Typography variant="subtitle2" fontWeight={600} mb={1}>
          {block.title}
        </Typography>
      )}
      {!valid ? (
        <Alert severity="info" sx={{ py: 0 }}>
          {t('assistant.chartInvalid')}
        </Alert>
      ) : (
        <Box sx={{ width: '100%', height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            {block.chart_type === 'pie' ? (
              <PieChart>
                <Pie data={rows} dataKey={first.key} nameKey={block.x_key} outerRadius="75%" isAnimationActive={false}>
                  {rows.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            ) : block.chart_type === 'line' ? (
              <LineChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={block.x_key} />
                <YAxis />
                <Tooltip />
                <Legend />
                {block.series.map((s, i) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label || s.key}
                    stroke={CHART_COLORS[i % CHART_COLORS.length]}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            ) : (
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={block.x_key} />
                <YAxis />
                <Tooltip />
                <Legend />
                {block.series.map((s, i) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label || s.key}
                    fill={CHART_COLORS[i % CHART_COLORS.length]}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </Box>
      )}
    </Paper>
  );
};

interface AssistantBlocksProps {
  blocks: AssistantBlock[];
  /** Título del PDF (normalmente la pregunta). Si falta, no se muestra el botón PDF. */
  pdfTitle?: string;
}

const AssistantBlocks: React.FC<AssistantBlocksProps> = ({ blocks, pdfTitle }) => {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const company = useExportCompany();
  const headerBlock = findHeaderBlock(blocks);
  const reportTitle = headerBlock?.title || pdfTitle || t('assistant.reportFallbackTitle');
  const range = headerRangeText(headerBlock);
  const tableCtx: TableExportCtx = {
    company,
    title: reportTitle,
    range,
    rangeLabel: t('assistant.range'),
    licenseLabel: t('reports.other.license', { defaultValue: 'License #' }),
  };

  const exportPdf = async () => {
    setExporting(true);
    setPdfError(false);
    try {
      await exportAssistantPdf(blocks, {
        title: reportTitle,
        subtitle: range || undefined,
        company,
        licenseLabel: tableCtx.licenseLabel,
        locale: i18n.language === 'es' ? 'es-ES' : 'en-US',
        container: ref.current,
        kpiLabel: t('assistant.kpiTitle'),
      });
    } catch {
      setPdfError(true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Box ref={ref} display="flex" flexDirection="column" gap={1.5}>
      {blocks.map((block, i) => {
        if (!block || typeof block !== 'object') return null;
        if (block.type === 'text') {
          return (
            <Typography key={i} variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              {block.content}
            </Typography>
          );
        }
        if (block.type === 'header') return <HeaderBlock key={i} block={block} />;
        if (block.type === 'table') return <TableBlock key={i} block={block} ctx={tableCtx} />;
        if (block.type === 'kpi') return <KpiBlock key={i} block={block} />;
        if (block.type === 'chart') return <ChartBlock key={i} block={block} index={i} />;
        return null;
      })}
      {pdfTitle !== undefined && blocks.length > 0 && (
        <Box display="flex" alignItems="center" gap={1} justifyContent="flex-end">
          <MuiTooltip title={t('assistant.exportPdf')}>
            <span>
              <IconButton
                size="small"
                aria-label={t('assistant.exportPdf')}
                disabled={exporting}
                onClick={() => void exportPdf()}
                sx={{ color: 'text.secondary' }}
              >
                {exporting ? <CircularProgress size={16} /> : <PictureAsPdfIcon fontSize="small" />}
              </IconButton>
            </span>
          </MuiTooltip>
          {pdfError && (
            <Typography variant="caption" color="error">
              {t('assistant.exportPdfError')}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
};

export default AssistantBlocks;
