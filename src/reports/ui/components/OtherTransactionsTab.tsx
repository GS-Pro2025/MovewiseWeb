import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControlLabel,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import TableChartIcon from '@mui/icons-material/TableChart';
import { useSnackbar } from 'notistack';
import {
  generateOtherTransactionsReport,
  type OtherTransactionsPeriod,
  type OtherTransactionsReport,
} from '../../data/OtherTransactionsReportRepository';
import {
  exportOtherTransactionsToExcel,
  exportOtherTransactionsToPDF,
  formatUSD,
  type ExportLabels,
} from './OtherTransactionsExport';
import { useExportCompany } from '../../../utils/export/companyHeader';

const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const fmtDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};

const Metric: React.FC<{ label: string; value: string; note?: string }> = ({ label, value, note }) => (
  <Paper variant="outlined" sx={{ p: 2, flex: '1 1 200px' }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="h5" fontWeight={700}>{value}</Typography>
    {note && <Typography variant="caption" color="text.secondary">{note}</Typography>}
  </Paper>
);

const OtherTransactionsTab: React.FC = () => {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();

  const [period, setPeriod] = useState<OtherTransactionsPeriod>('weekly');
  const [date, setDate] = useState(todayStr());
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [useAi, setUseAi] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OtherTransactionsReport | null>(null);
  const [filter, setFilter] = useState<string | null>(null);

  const company = useExportCompany();

  const canGenerate = period !== 'monthly' ? !!date : !!month;

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await generateOtherTransactionsReport({
        period,
        date: period !== 'monthly' ? date : `${month}-01`,
        use_ai: useAi,
      });
      setResult(data);
      setFilter(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('reports.other.error');
      setError(msg);
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const visibleTx = useMemo(
    () => (result ? result.transactions.filter((x) => !filter || x.category === filter) : []),
    [result, filter],
  );

  const handleExport = (kind: 'pdf' | 'excel') => {
    if (!result) return;
    const name = `${t('reports.other.fileName')}_${result.start_date}_${result.end_date}`;
    const L: ExportLabels = {
      reportTitle: t('reports.other.reportTitle'),
      license: t('reports.other.license'),
      metric: t('reports.other.metric'),
      value: t('reports.other.value'),
      period: t('reports.other.period'),
      weekly: t('reports.other.weekly'),
      biweekly: t('reports.other.biweekly'),
      monthly: t('reports.other.monthly'),
      dateRange: t('reports.other.dateRange'),
      totalOther: t('reports.other.totalOther'),
      workedDays: t('reports.other.workedDays'),
      fixedPerDay: t('reports.other.fixedPerDay'),
      count: t('reports.other.count'),
      category: t('reports.other.category'),
      total: t('reports.other.total'),
      perDay: t('reports.other.perDay'),
      date: t('reports.other.date'),
      description: t('reports.other.description'),
      amount: t('reports.other.amount'),
      categories: t('reports.other.categories'),
      transactions: t('reports.other.transactions'),
      summary: t('reports.other.summary'),
    };
    try {
      if (kind === 'pdf') exportOtherTransactionsToPDF(result, name, L, company);
      else exportOtherTransactionsToExcel(result, name, L, company);
    } catch (err) {
      enqueueSnackbar(err instanceof Error ? err.message : t('reports.other.exportError'), { variant: 'error' });
    }
  };

  return (
    <Box display="flex" flexDirection="column" gap={3}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box display="flex" flexWrap="wrap" gap={2} alignItems="center">
          <ToggleButtonGroup
            exclusive
            size="small"
            value={period}
            onChange={(_, v: OtherTransactionsPeriod | null) => v && setPeriod(v)}
          >
            <ToggleButton value="weekly">{t('reports.other.weekly')}</ToggleButton>
            <ToggleButton value="biweekly">{t('reports.other.biweekly')}</ToggleButton>
            <ToggleButton value="monthly">{t('reports.other.monthly')}</ToggleButton>
          </ToggleButtonGroup>

          {period !== 'monthly' ? (
            <TextField
              type="date"
              size="small"
              label={t('reports.other.date')}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          ) : (
            <TextField
              type="month"
              size="small"
              label={t('reports.other.month')}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          )}

          <FormControlLabel
            control={<Switch checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />}
            label={t('reports.other.useAi')}
          />

          <Button
            variant="contained"
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <PlayArrowIcon />}
            disabled={loading || !canGenerate}
            onClick={handleGenerate}
          >
            {loading ? t('reports.other.generating') : t('reports.other.generate')}
          </Button>
        </Box>
        {period === 'weekly' && (
          <Typography variant="caption" color="text.secondary" display="block" mt={1}>
            {t('reports.other.weekHint')}
          </Typography>
        )}
        {period === 'biweekly' && (
          <Typography variant="caption" color="text.secondary" display="block" mt={1}>
            {t('reports.other.biweeklyHint')}
          </Typography>
        )}
      </Paper>

      {error && <Alert severity="error">{error}</Alert>}

      {result && (
        <>
          <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Typography variant="subtitle1" fontWeight={600}>
              {t('reports.other.range')}: {fmtDate(result.start_date)} - {fmtDate(result.end_date)}
            </Typography>
            <Box display="flex" gap={1}>
              <Button size="small" variant="outlined" startIcon={<PictureAsPdfIcon />} onClick={() => handleExport('pdf')}>
                PDF
              </Button>
              <Button size="small" variant="outlined" startIcon={<TableChartIcon />} onClick={() => handleExport('excel')}>
                Excel
              </Button>
            </Box>
          </Box>

          {!result.ai_used && (
            <Alert severity="info" variant="outlined">
              {t('reports.other.aiFallback')}
              {result.ai_error ? ` (${result.ai_error})` : ''}
            </Alert>
          )}

          <Box display="flex" flexWrap="wrap" gap={2}>
            <Metric label={t('reports.other.totalOther')} value={formatUSD(result.total)} />
            <Metric label={t('reports.other.workedDays')} value={String(result.worked_days)} />
            <Metric
              label={t('reports.other.fixedPerDay')}
              value={result.fixed_cost_per_day == null ? '—' : formatUSD(result.fixed_cost_per_day)}
              note={result.fixed_cost_per_day == null ? t('reports.other.noWorkedDays') : undefined}
            />
            <Metric label={t('reports.other.count')} value={String(result.transactions.length)} />
          </Box>

          <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t('reports.other.category')}</TableCell>
                  <TableCell align="right">{t('reports.other.count')}</TableCell>
                  <TableCell align="right">{t('reports.other.total')}</TableCell>
                  <TableCell align="right">%</TableCell>
                  <TableCell align="right">{t('reports.other.perDay')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.categories.map((c) => (
                  <TableRow
                    key={c.category}
                    hover
                    selected={filter === c.category}
                    onClick={() => setFilter(filter === c.category ? null : c.category)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell>{c.category}</TableCell>
                    <TableCell align="right">{c.count}</TableCell>
                    <TableCell align="right">{formatUSD(c.total)}</TableCell>
                    <TableCell align="right">{Number(c.percentage).toFixed(1)}%</TableCell>
                    <TableCell align="right">{c.per_day == null ? '—' : formatUSD(c.per_day)}</TableCell>
                  </TableRow>
                ))}
                {result.categories.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">{t('reports.other.empty')}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Paper>

          <Box>
            <Box display="flex" alignItems="center" gap={1} mb={1} minHeight={32}>
              <Typography variant="subtitle1" fontWeight={600}>{t('reports.other.detail')}</Typography>
              {filter && <Chip size="small" label={filter} onDelete={() => setFilter(null)} />}
            </Box>
            <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t('reports.other.date')}</TableCell>
                    <TableCell>{t('reports.other.description')}</TableCell>
                    <TableCell>{t('reports.other.category')}</TableCell>
                    <TableCell align="right">{t('reports.other.amount')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleTx.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell>{fmtDate(x.date)}</TableCell>
                      <TableCell>{x.description}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={x.category}
                          onClick={() => setFilter(filter === x.category ? null : x.category)}
                        />
                      </TableCell>
                      <TableCell align="right">{formatUSD(x.amount)}</TableCell>
                    </TableRow>
                  ))}
                  {visibleTx.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">{t('reports.other.empty')}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        </>
      )}
    </Box>
  );
};

export default OtherTransactionsTab;
