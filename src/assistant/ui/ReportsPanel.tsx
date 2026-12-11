import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Paper,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ScheduleSendIcon from '@mui/icons-material/ScheduleSend';
import type { AssistantBlock, AssistantReport, AssistantSchedule } from '../domain/AssistantModels';
import { deleteReport, deleteSchedule, listReports, runReport } from '../data/AssistantRepository';
import { assistantErrorMessage, formatDateTime, formatHour, formatRelative, weekdayName } from './assistantUtils';
import { ConfirmDialog, ScheduleReportDialog } from './AssistantDialogs';
import AssistantBlocks from './AssistantBlocks';

interface RunState {
  loading: boolean;
  error: string | null;
  blocks: AssistantBlock[] | null;
}

const ReportsPanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [reports, setReports] = useState<AssistantReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<Record<string, RunState>>({});
  const [toDelete, setToDelete] = useState<AssistantReport | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [scheduleFor, setScheduleFor] = useState<AssistantReport | null>(null);
  const [unscheduling, setUnscheduling] = useState<AssistantReport | null>(null);
  const [unscheduleBusy, setUnscheduleBusy] = useState(false);
  const runControllers = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    const controllers = runControllers.current;
    return () => controllers.forEach((c) => c.abort());
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      setReports(await listReports(signal));
    } catch (err) {
      if (signal?.aborted) return;
      setError(assistantErrorMessage(err, t));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const run = async (report: AssistantReport) => {
    const key = String(report.id);
    if (runControllers.current.has(key)) return;
    const controller = new AbortController();
    runControllers.current.set(key, controller);
    setRuns((prev) => ({ ...prev, [key]: { loading: true, error: null, blocks: null } }));
    try {
      const blocks = await runReport(report.id, controller.signal);
      if (controller.signal.aborted) return;
      setRuns((prev) => ({ ...prev, [key]: { loading: false, error: null, blocks } }));
    } catch (err) {
      if (controller.signal.aborted) return;
      setRuns((prev) => ({ ...prev, [key]: { loading: false, error: assistantErrorMessage(err, t), blocks: null } }));
    } finally {
      if (runControllers.current.get(key) === controller) runControllers.current.delete(key);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteReport(toDelete.id);
      const key = String(toDelete.id);
      setReports((prev) => prev.filter((r) => r.id !== toDelete.id));
      setRuns((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (err) {
      setError(assistantErrorMessage(err, t));
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const setReportSchedule = (id: number | string, schedule: AssistantSchedule | null) =>
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, schedule } : r)));

  const confirmUnschedule = async () => {
    if (!unscheduling) return;
    setUnscheduleBusy(true);
    try {
      await deleteSchedule(unscheduling.id);
      setReportSchedule(unscheduling.id, null);
    } catch (err) {
      setError(assistantErrorMessage(err, t));
    } finally {
      setUnscheduleBusy(false);
      setUnscheduling(null);
    }
  };

  const describeSchedule = (s: AssistantSchedule) => {
    const hour = formatHour(s.hour);
    if (s.frequency === 'weekly' && s.weekday != null) {
      return t('assistant.scheduleDescWeekly', { day: weekdayName(s.weekday, i18n.language), hour });
    }
    if (s.frequency === 'monthly' && s.day_of_month != null) {
      return t('assistant.scheduleDescMonthly', { day: s.day_of_month, hour });
    }
    return t('assistant.scheduleDescDaily', { hour });
  };

  return (
    <Box flex={1} overflow="auto">
      {loading && (
        <Box display="flex" justifyContent="center" p={4}>
          <CircularProgress />
        </Box>
      )}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} action={<Button size="small" onClick={() => void load()}>{t('assistant.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!loading && !error && reports.length === 0 && (
        <Typography color="text.secondary" textAlign="center" py={4}>
          {t('assistant.noReports')}
        </Typography>
      )}
      <Box display="flex" flexDirection="column" gap={2}>
        {reports.map((r) => {
          const state = runs[String(r.id)];
          return (
            <Paper key={r.id} variant="outlined" sx={{ p: 1.5 }}>
              <Box display="flex" alignItems="flex-start" justifyContent="space-between" gap={1}>
                <Box minWidth={0}>
                  <Typography fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                    {r.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                    {r.prompt}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formatRelative(r.created_at, i18n.language)}
                  </Typography>
                  {r.schedule && (
                    <Box mt={0.5}>
                      <Typography variant="body2" fontWeight={500}>
                        {describeSchedule(r.schedule)}
                        {!r.schedule.enabled && ` (${t('assistant.schedulePaused')})`}
                      </Typography>
                      {r.schedule.enabled && r.schedule.next_run_at && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          {t('assistant.scheduleNext', { date: formatDateTime(r.schedule.next_run_at, i18n.language) })}
                        </Typography>
                      )}
                      {r.schedule.last_sent_at && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          {t('assistant.scheduleLast', { date: formatDateTime(r.schedule.last_sent_at, i18n.language) })}
                        </Typography>
                      )}
                      {r.schedule.last_error && (
                        <Typography variant="caption" color="error" display="block" sx={{ wordBreak: 'break-word' }}>
                          {t('assistant.scheduleLastError', { error: r.schedule.last_error })}
                        </Typography>
                      )}
                    </Box>
                  )}
                </Box>
                <Box display="flex" alignItems="center" gap={0.5} flexShrink={0} flexWrap="wrap" justifyContent="flex-end">
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={state?.loading ? <CircularProgress size={14} color="inherit" /> : <PlayArrowIcon />}
                    disabled={state?.loading}
                    onClick={() => void run(r)}
                  >
                    {t('assistant.runReport')}
                  </Button>
                  <Button size="small" variant="outlined" startIcon={<ScheduleSendIcon />} onClick={() => setScheduleFor(r)}>
                    {t('assistant.scheduleButton')}
                  </Button>
                  {r.schedule && (
                    <Button size="small" color="inherit" onClick={() => setUnscheduling(r)}>
                      {t('assistant.scheduleRemove')}
                    </Button>
                  )}
                  <IconButton size="small" aria-label={t('assistant.delete')} onClick={() => setToDelete(r)}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Box>
              </Box>
              {state?.error && (
                <Alert severity="error" sx={{ mt: 1.5 }}>
                  {state.error}
                </Alert>
              )}
              {state?.blocks && (
                <Box mt={1.5}>
                  <AssistantBlocks blocks={state.blocks} pdfTitle={r.name} />
                </Box>
              )}
            </Paper>
          );
        })}
      </Box>
      <ConfirmDialog
        open={toDelete !== null}
        title={t('assistant.deleteReportTitle')}
        text={t('assistant.deleteReportText', { name: toDelete?.name ?? '' })}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
      <ScheduleReportDialog
        key={scheduleFor ? String(scheduleFor.id) : 'none'}
        reportId={scheduleFor?.id ?? null}
        current={scheduleFor?.schedule ?? null}
        onClose={() => setScheduleFor(null)}
        onSaved={(id, schedule) => {
          setReportSchedule(id, schedule);
          setScheduleFor(null);
        }}
      />
      <ConfirmDialog
        open={unscheduling !== null}
        title={t('assistant.scheduleRemoveTitle')}
        text={t('assistant.scheduleRemoveText', { name: unscheduling?.name ?? '' })}
        confirmLabel={t('assistant.scheduleRemove')}
        busy={unscheduleBusy}
        onConfirm={() => void confirmUnschedule()}
        onClose={() => setUnscheduling(null)}
      />
    </Box>
  );
};

export default ReportsPanel;
