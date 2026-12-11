import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { createReport, setSchedule } from '../data/AssistantRepository';
import type { AssistantSchedule, AssistantScheduleFrequency } from '../domain/AssistantModels';
import { assistantErrorMessage, formatHour, weekdayName } from './assistantUtils';

interface ConfirmProps {
  open: boolean;
  title: string;
  text: string;
  busy?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmProps> = ({ open, title, text, busy, confirmLabel, onConfirm, onClose }) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{text}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {t('assistant.cancel')}
        </Button>
        <Button color="error" variant="contained" onClick={onConfirm} disabled={busy}>
          {busy ? <CircularProgress size={18} /> : confirmLabel ?? t('assistant.delete')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

interface SaveProps {
  /** Pregunta del usuario a guardar; null = cerrado. */
  prompt: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export const SaveReportDialog: React.FC<SaveProps> = ({ prompt, onClose, onSaved }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setName('');
    setError(null);
    onClose();
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || prompt === null) return;
    setBusy(true);
    setError(null);
    try {
      await createReport(trimmed, prompt);
      setName('');
      onSaved();
    } catch (err) {
      setError(assistantErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={prompt !== null} onClose={close} maxWidth="xs" fullWidth>
      <DialogTitle>{t('assistant.saveReportTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2, wordBreak: 'break-word' }}>{prompt}</DialogContentText>
        <TextField
          autoFocus
          fullWidth
          size="small"
          label={t('assistant.reportName')}
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 120))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save();
          }}
          disabled={busy}
        />
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          {t('assistant.cancel')}
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy || !name.trim()}>
          {busy ? <CircularProgress size={18} /> : t('assistant.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

interface ScheduleProps {
  /** Informe a programar; null = cerrado. */
  reportId: number | string | null;
  current: AssistantSchedule | null;
  onClose: () => void;
  onSaved: (reportId: number | string, schedule: AssistantSchedule) => void;
}

export const ScheduleReportDialog: React.FC<ScheduleProps> = ({ reportId, current, onClose, onSaved }) => {
  const { t, i18n } = useTranslation();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [frequency, setFrequency] = useState<AssistantScheduleFrequency>(current?.frequency ?? 'weekly');
  const [weekday, setWeekday] = useState(current?.weekday ?? 0);
  const [dayOfMonth, setDayOfMonth] = useState(current?.day_of_month ?? 1);
  const [hour, setHour] = useState(current?.hour ?? 8);
  const [enabled, setEnabled] = useState(current?.enabled ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setError(null);
    onClose();
  };

  const save = async () => {
    if (reportId === null) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await setSchedule(reportId, {
        frequency,
        ...(frequency === 'weekly' ? { weekday } : {}),
        ...(frequency === 'monthly' ? { day_of_month: dayOfMonth } : {}),
        hour,
        timezone,
        enabled,
      });
      onSaved(reportId, saved);
    } catch (err) {
      setError(assistantErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={reportId !== null} onClose={close} maxWidth="xs" fullWidth>
      <DialogTitle>{t('assistant.scheduleTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{t('assistant.scheduleEmailNote')}</DialogContentText>
        <TextField
          select
          fullWidth
          size="small"
          margin="dense"
          label={t('assistant.scheduleFrequency')}
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as AssistantScheduleFrequency)}
          disabled={busy}
        >
          <MenuItem value="daily">{t('assistant.scheduleDaily')}</MenuItem>
          <MenuItem value="weekly">{t('assistant.scheduleWeekly')}</MenuItem>
          <MenuItem value="monthly">{t('assistant.scheduleMonthly')}</MenuItem>
        </TextField>
        {frequency === 'weekly' && (
          <TextField
            select
            fullWidth
            size="small"
            margin="dense"
            label={t('assistant.scheduleWeekday')}
            value={weekday}
            onChange={(e) => setWeekday(Number(e.target.value))}
            disabled={busy}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <MenuItem key={d} value={d} sx={{ textTransform: 'capitalize' }}>
                {weekdayName(d, i18n.language)}
              </MenuItem>
            ))}
          </TextField>
        )}
        {frequency === 'monthly' && (
          <TextField
            select
            fullWidth
            size="small"
            margin="dense"
            label={t('assistant.scheduleDayOfMonth')}
            value={dayOfMonth}
            onChange={(e) => setDayOfMonth(Number(e.target.value))}
            disabled={busy}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
              <MenuItem key={d} value={d}>
                {d}
              </MenuItem>
            ))}
          </TextField>
        )}
        <TextField
          select
          fullWidth
          size="small"
          margin="dense"
          label={t('assistant.scheduleHour')}
          value={hour}
          onChange={(e) => setHour(Number(e.target.value))}
          disabled={busy}
        >
          {Array.from({ length: 24 }, (_, i) => i).map((h) => (
            <MenuItem key={h} value={h}>
              {formatHour(h)}
            </MenuItem>
          ))}
        </TextField>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
          {t('assistant.scheduleTimezone', { timezone })}
        </Typography>
        <FormControlLabel
          sx={{ display: 'block', mt: 1 }}
          control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={busy} />}
          label={enabled ? t('assistant.scheduleActive') : t('assistant.schedulePaused')}
        />
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          {t('assistant.cancel')}
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy}>
          {busy ? <CircularProgress size={18} /> : t('assistant.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
