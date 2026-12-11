import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import Cookies from 'js-cookie';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputBase,
  Paper,
  Snackbar,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import MenuOpenIcon from '@mui/icons-material/MenuOpen';
import MenuIcon from '@mui/icons-material/Menu';
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined';
import { decodeJWTAsync } from '../../service/tokenDecoder';
import { fetchUserProfile } from '../../service/userService';
import type { UserProfile } from '../../models/UserModels';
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
import { assistantErrorMessage, initialsOf } from './assistantUtils';
import { AiAvatar, TypingDots, UserAvatar } from './ChatParts';

const BRAND = '#0B2863';

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const NARROW_QUERY = '(max-width: 899px)';

const AssistantPage: React.FC = () => {
  const { t, i18n } = useTranslation();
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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    decodeJWTAsync(Cookies.get('authToken') ?? '').then((payload) => {
      setIsAdmin(payload?.is_admin === true);
      const personId = Number(payload?.person_id);
      if (personId) fetchUserProfile(personId).then(setProfile).catch(() => setProfile(null));
    });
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
            createdAt: m.created_at,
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

    setMessages((prev) => [...prev, { id: newId(), role: 'user', text: question, createdAt: new Date().toISOString() }]);
    setInput('');
    setLoading(true);
    setConversationError(null);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await sendAssistantChat(question, conversationId, controller.signal);
      setMessages((prev) => [...prev, { id: String(res.message_id), role: 'assistant', blocks: res.blocks, createdAt: new Date().toISOString() }]);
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
        { id: newId(), role: 'assistant', error: true, createdAt: new Date().toISOString(), blocks: [{ type: 'text', content: detail }] },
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

  const initials = initialsOf(profile?.person?.first_name, profile?.person?.last_name);
  const userName = profile?.person?.first_name?.trim() ?? '';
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
              <Paper
                variant="outlined"
                sx={{ flex: 1, overflowY: 'auto', px: { xs: 1.5, md: 3 }, py: 2, bgcolor: '#f8f9fc', borderRadius: 3 }}
              >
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
                  <Box textAlign="center" py={{ xs: 3, md: 6 }} maxWidth={720} mx="auto">
                    <Box display="flex" justifyContent="center" mb={2}>
                      <AiAvatar size={88} />
                    </Box>
                    <Typography variant="h5" fontWeight={700} sx={{ color: BRAND }} gutterBottom>
                      {userName ? t('assistant.greeting', { name: userName }) : t('assistant.emptyTitle')}
                    </Typography>
                    <Typography variant="body1" fontWeight={500} gutterBottom>
                      {t('assistant.emptyTitle')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" mb={3}>
                      {t('assistant.suggestionsTitle')}
                    </Typography>
                    <Box display="grid" gap={1.5} sx={{ gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
                      {suggestionList.map((s) => (
                        <Paper
                          key={s}
                          variant="outlined"
                          component="button"
                          type="button"
                          onClick={() => void send(s)}
                          sx={{
                            p: 1.5,
                            textAlign: 'left',
                            cursor: 'pointer',
                            font: 'inherit',
                            fontSize: 14,
                            color: 'text.primary',
                            bgcolor: '#fff',
                            borderRadius: 2,
                            transition: 'border-color .15s, box-shadow .15s',
                            '&:hover, &:focus-visible': {
                              borderColor: BRAND,
                              boxShadow: '0 2px 8px rgba(11,40,99,.12)',
                              outline: 'none',
                            },
                          }}
                        >
                          {s}
                        </Paper>
                      ))}
                    </Box>
                  </Box>
                ) : (
                  <Box display="flex" flexDirection="column" gap={2.5} maxWidth={900} mx="auto">
                    {messages.map((m, idx) => {
                      const question = [...messages.slice(0, idx)].reverse().find((x) => x.role === 'user')?.text;
                      const isUser = m.role === 'user';
                      const time = m.createdAt
                        ? new Date(m.createdAt).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
                        : '';
                      return (
                        <Box
                          key={m.id}
                          display="flex"
                          gap={1.25}
                          alignItems="flex-start"
                          flexDirection={isUser ? 'row-reverse' : 'row'}
                        >
                          {isUser ? <UserAvatar photo={profile?.photo} initials={initials} /> : <AiAvatar />}
                          <Box
                            display="flex"
                            flexDirection="column"
                            alignItems={isUser ? 'flex-end' : 'flex-start'}
                            minWidth={0}
                            sx={{ maxWidth: isUser ? { xs: '82%', md: '75%' } : 'calc(100% - 52px)', width: isUser ? 'auto' : 'calc(100% - 52px)' }}
                          >
                            <Box display="flex" alignItems="center" gap={0.75} mb={0.5} px={0.5}>
                              <Typography variant="caption" fontWeight={600} color="text.secondary">
                                {isUser ? t('assistant.you') : t('assistant.assistantLabel')}
                              </Typography>
                              {time && (
                                <Typography variant="caption" color="text.disabled" sx={{ fontSize: 11 }}>
                                  {time}
                                </Typography>
                              )}
                              {isUser && m.text && (
                                <Tooltip title={t('assistant.saveAsReport')}>
                                  <IconButton
                                    size="small"
                                    sx={{ p: 0.25, color: 'text.secondary' }}
                                    aria-label={t('assistant.saveAsReport')}
                                    onClick={() => setReportPrompt(m.text ?? '')}
                                  >
                                    <BookmarkAddOutlinedIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                            <Paper
                              elevation={0}
                              sx={{
                                px: 2,
                                py: 1.25,
                                width: isUser ? 'auto' : '100%',
                                maxWidth: '100%',
                                bgcolor: isUser ? BRAND : m.error ? '#fdecea' : '#fff',
                                color: isUser ? '#fff' : 'inherit',
                                border: isUser ? 'none' : `1px solid ${m.error ? '#f5c6c2' : '#e0e3eb'}`,
                                borderRadius: 3,
                                borderTopRightRadius: isUser ? 4 : undefined,
                                borderTopLeftRadius: isUser ? undefined : 4,
                              }}
                            >
                              {isUser ? (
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
                        </Box>
                      );
                    })}
                    {loading && (
                      <Box display="flex" gap={1.25} alignItems="flex-start" role="status" aria-label={t('assistant.thinking')}>
                        <AiAvatar />
                        <Paper
                          elevation={0}
                          sx={{ px: 2, py: 1.5, bgcolor: '#fff', border: '1px solid #e0e3eb', borderRadius: 3, borderTopLeftRadius: 4 }}
                        >
                          <TypingDots />
                        </Paper>
                      </Box>
                    )}
                    <div ref={bottomRef} />
                  </Box>
                )}
              </Paper>

              <Paper
                component="form"
                variant="outlined"
                sx={{
                  mt: 1.5,
                  pl: 2,
                  pr: 0.75,
                  py: 0.5,
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 1,
                  borderRadius: 4,
                  bgcolor: '#fff',
                  '&:focus-within': { borderColor: BRAND, boxShadow: '0 0 0 1px #0B2863' },
                }}
                onSubmit={(e: React.FormEvent) => {
                  e.preventDefault();
                  void send(input);
                }}
              >
                <InputBase
                  fullWidth
                  multiline
                  maxRows={5}
                  value={input}
                  placeholder={t('assistant.placeholder')}
                  inputProps={{ 'aria-label': t('assistant.placeholder') }}
                  onChange={(e) => setInput(e.target.value.slice(0, 4000))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void send(input);
                    }
                  }}
                  disabled={loading || loadingConversation}
                  sx={{ py: 0.75, fontSize: 14.5 }}
                />
                <IconButton
                  type="submit"
                  disabled={loading || loadingConversation || !input.trim()}
                  aria-label={t('assistant.send')}
                  sx={{
                    mb: 0.25,
                    bgcolor: BRAND,
                    color: '#fff',
                    '&:hover': { bgcolor: '#0a2252' },
                    '&.Mui-disabled': { bgcolor: '#e0e3eb', color: '#9aa3b8' },
                  }}
                >
                  <SendIcon fontSize="small" />
                </IconButton>
              </Paper>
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
