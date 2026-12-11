import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import Cookies from 'js-cookie';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Snackbar,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import MenuOpenIcon from '@mui/icons-material/MenuOpen';
import MenuIcon from '@mui/icons-material/Menu';
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined';
import { decodeJWTAsync } from '../../service/tokenDecoder';
import {
  AssistantHttpError,
  getConversation,
  listConversations,
  sendAssistantChat,
} from '../data/AssistantRepository';
import type { AssistantConversationSummary, AssistantUiMessage } from '../domain/AssistantModels';
import AssistantBlocks from './AssistantBlocks';
import ConversationList from './ConversationList';
import ReportsPanel from './ReportsPanel';
import { SaveReportDialog } from './AssistantDialogs';
import { assistantErrorMessage } from './assistantUtils';

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const NARROW_QUERY = '(max-width: 899px)';

const AssistantPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<'chat' | 'reports'>('chat');
  const [messages, setMessages] = useState<AssistantUiMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [conversationError, setConversationError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AssistantConversationSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(() => !window.matchMedia(NARROW_QUERY).matches);
  const [reportPrompt, setReportPrompt] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const skipLoadRef = useRef<string | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    decodeJWTAsync(Cookies.get('authToken') ?? '').then((payload) =>
      setIsAdmin(payload?.is_admin === true),
    );
    return () => abortRef.current?.abort();
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations(await listConversations());
      setListError(null);
    } catch (err) {
      setListError(assistantErrorMessage(err, t));
    } finally {
      setListLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (isAdmin) void refreshConversations();
  }, [isAdmin, refreshConversations]);

  // Cargar la conversación indicada en la URL.
  useEffect(() => {
    if (!isAdmin) return;
    if (conversationId && skipLoadRef.current === conversationId) {
      skipLoadRef.current = null;
      return;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setLoadingConversation(false);
    setConversationError(null);
    if (!conversationId) {
      setMessages([]);
      return;
    }
    const controller = new AbortController();
    setLoadingConversation(true);
    getConversation(conversationId, controller.signal)
      .then((conv) =>
        setMessages(
          conv.messages.map((m) => ({
            id: String(m.id),
            role: m.role,
            text: m.role === 'user' ? m.content ?? '' : undefined,
            blocks: m.role === 'assistant' ? m.blocks ?? [] : undefined,
          })),
        ),
      )
      .catch((err) => {
        if (controller.signal.aborted) return;
        setMessages([]);
        setConversationError(assistantErrorMessage(err, tRef.current));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingConversation(false);
      });
    return () => controller.abort();
  }, [conversationId, isAdmin]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || loading || loadingConversation) return;

    setMessages((prev) => [...prev, { id: newId(), role: 'user', text: question }]);
    setInput('');
    setLoading(true);
    setConversationError(null);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await sendAssistantChat(question, conversationId, controller.signal);
      setMessages((prev) => [...prev, { id: String(res.message_id), role: 'assistant', blocks: res.blocks }]);
      if (!conversationId) {
        skipLoadRef.current = String(res.conversation_id);
        navigate(`/app/assistant/${res.conversation_id}`);
      }
      void refreshConversations();
    } catch (err) {
      if (controller.signal.aborted) return;
      const detail = assistantErrorMessage(err, t);
      const createdId = err instanceof AssistantHttpError ? err.conversationId : undefined;
      if (createdId != null && !conversationId) {
        skipLoadRef.current = String(createdId);
        navigate(`/app/assistant/${createdId}`);
        void refreshConversations();
      }
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'assistant', error: true, blocks: [{ type: 'text', content: detail }] },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  };

  const newConversation = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setMessages([]);
    setConversationError(null);
    setTab('chat');
    if (conversationId) navigate('/app/assistant');
    if (window.matchMedia(NARROW_QUERY).matches) setListOpen(false);
  };

  const selectConversation = (id: string) => {
    setTab('chat');
    if (id !== conversationId) navigate(`/app/assistant/${id}`);
    if (window.matchMedia(NARROW_QUERY).matches) setListOpen(false);
  };

  const onConversationDeleted = (id: string) => {
    setConversations((prev) => prev.filter((c) => String(c.id) !== id));
    if (id === conversationId) newConversation();
  };

  if (isAdmin === null) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  if (!isAdmin) {
    return (
      <Box p={3}>
        <Alert severity="warning">{t('assistant.adminOnly')}</Alert>
      </Box>
    );
  }

  const suggestions = t('assistant.suggestions', { returnObjects: true }) as unknown;
  const suggestionList = Array.isArray(suggestions) ? (suggestions as string[]) : [];

  return (
    <Box p={{ xs: 1.5, md: 3 }} display="flex" flexDirection="column" height="calc(100vh - 32px)" maxWidth={1400} mx="auto">
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={1} gap={1}>
        <Box display="flex" alignItems="center" gap={1} minWidth={0}>
          <Tooltip title={t('assistant.toggleHistory')}>
            <IconButton size="small" onClick={() => setListOpen((o) => !o)} aria-label={t('assistant.toggleHistory')}>
              {listOpen ? <MenuOpenIcon /> : <MenuIcon />}
            </IconButton>
          </Tooltip>
          <Box minWidth={0}>
            <Typography variant="h5" fontWeight={700} sx={{ color: '#0B2863' }}>
              {t('assistant.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
              {t('assistant.subtitle')}
            </Typography>
          </Box>
        </Box>
      </Box>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1, minHeight: 36 }}>
        <Tab value="chat" label={t('assistant.tabChat')} sx={{ minHeight: 36 }} />
        <Tab value="reports" label={t('assistant.tabReports')} sx={{ minHeight: 36 }} />
      </Tabs>

      <Box display="flex" gap={2} flex={1} minHeight={0}>
        {listOpen && (
          <Box
            sx={{
              width: { xs: '100%', md: 270 },
              flexShrink: 0,
              minHeight: 0,
              display: { xs: 'block', md: 'block' },
            }}
          >
            <ConversationList
              conversations={conversations}
              loading={listLoading}
              error={listError}
              activeId={conversationId}
              onSelect={selectConversation}
              onNew={newConversation}
              onDeleted={onConversationDeleted}
            />
          </Box>
        )}

        <Box
          flex={1}
          minWidth={0}
          display={{ xs: listOpen ? 'none' : 'flex', md: 'flex' }}
          flexDirection="column"
        >
          {tab === 'reports' ? (
            <ReportsPanel />
          ) : (
            <>
              <Paper variant="outlined" sx={{ flex: 1, overflowY: 'auto', p: 2, bgcolor: '#f8f9fc' }}>
                {loadingConversation ? (
                  <Box display="flex" justifyContent="center" py={6}>
                    <CircularProgress />
                  </Box>
                ) : conversationError ? (
                  <Alert
                    severity="error"
                    action={
                      <Button size="small" onClick={newConversation}>
                        {t('assistant.clear')}
                      </Button>
                    }
                  >
                    {conversationError}
                  </Alert>
                ) : messages.length === 0 && !loading ? (
                  <Box textAlign="center" py={6}>
                    <Typography variant="h6" gutterBottom>
                      {t('assistant.emptyTitle')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" mb={2}>
                      {t('assistant.suggestionsTitle')}
                    </Typography>
                    <Box display="flex" flexWrap="wrap" gap={1} justifyContent="center">
                      {suggestionList.map((s) => (
                        <Chip key={s} label={s} onClick={() => void send(s)} variant="outlined" clickable />
                      ))}
                    </Box>
                  </Box>
                ) : (
                  <Box display="flex" flexDirection="column" gap={2}>
                    {messages.map((m, idx) => {
                      const question = [...messages.slice(0, idx)].reverse().find((x) => x.role === 'user')?.text;
                      return (
                        <Box key={m.id} display="flex" justifyContent={m.role === 'user' ? 'flex-end' : 'flex-start'}>
                          <Paper
                            elevation={0}
                            sx={{
                              p: 1.5,
                              maxWidth: m.role === 'user' ? '75%' : '100%',
                              width: m.role === 'user' ? 'auto' : '100%',
                              bgcolor: m.role === 'user' ? '#0B2863' : m.error ? '#fdecea' : '#fff',
                              color: m.role === 'user' ? '#fff' : 'inherit',
                              border: m.role === 'user' ? 'none' : '1px solid #e0e3eb',
                            }}
                          >
                            <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} mb={0.5}>
                              <Typography variant="caption" sx={{ opacity: 0.7 }}>
                                {m.role === 'user' ? t('assistant.you') : t('assistant.assistantLabel')}
                              </Typography>
                              {m.role === 'user' && m.text && (
                                <Tooltip title={t('assistant.saveAsReport')}>
                                  <IconButton
                                    size="small"
                                    sx={{ color: '#fff', p: 0.25 }}
                                    aria-label={t('assistant.saveAsReport')}
                                    onClick={() => setReportPrompt(m.text ?? '')}
                                  >
                                    <BookmarkAddOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                            {m.role === 'user' ? (
                              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                {m.text}
                              </Typography>
                            ) : (
                              <AssistantBlocks
                                blocks={m.blocks ?? []}
                                pdfTitle={m.error ? undefined : question ?? t('assistant.title')}
                              />
                            )}
                          </Paper>
                        </Box>
                      );
                    })}
                    {loading && (
                      <Box display="flex" alignItems="center" gap={1} color="text.secondary">
                        <CircularProgress size={18} />
                        <Typography variant="body2">{t('assistant.thinking')}</Typography>
                      </Box>
                    )}
                    <div ref={bottomRef} />
                  </Box>
                )}
              </Paper>

              <Box
                component="form"
                mt={2}
                display="flex"
                gap={1}
                onSubmit={(e: React.FormEvent) => {
                  e.preventDefault();
                  void send(input);
                }}
              >
                <TextField
                  fullWidth
                  multiline
                  maxRows={4}
                  size="small"
                  value={input}
                  placeholder={t('assistant.placeholder')}
                  onChange={(e) => setInput(e.target.value.slice(0, 4000))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void send(input);
                    }
                  }}
                  disabled={loading || loadingConversation}
                />
                <IconButton
                  type="submit"
                  color="primary"
                  disabled={loading || loadingConversation || !input.trim()}
                  aria-label={t('assistant.send')}
                >
                  <SendIcon />
                </IconButton>
              </Box>
              <Typography variant="caption" color="text.secondary" mt={1}>
                {t('assistant.disclaimer')}
              </Typography>
            </>
          )}
        </Box>
      </Box>

      <SaveReportDialog
        prompt={reportPrompt}
        onClose={() => setReportPrompt(null)}
        onSaved={() => {
          setReportPrompt(null);
          setSavedNotice(true);
        }}
      />
      <Snackbar
        open={savedNotice}
        autoHideDuration={3000}
        onClose={() => setSavedNotice(false)}
        message={t('assistant.reportSaved')}
      />
    </Box>
  );
};

export default AssistantPage;
