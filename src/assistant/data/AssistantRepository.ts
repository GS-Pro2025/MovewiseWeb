import Cookies from 'js-cookie';
import type {
  AssistantBlock,
  AssistantChatResponse,
  AssistantConversation,
  AssistantConversationSummary,
  AssistantReport,
  AssistantSchedule,
  AssistantScheduleInput,
} from '../domain/AssistantModels';

const BASE_URL_API = import.meta.env.VITE_URL_BASE || 'http://127.0.0.1:8000';

export class AssistantHttpError extends Error {
  status: number;
  /** Conversación creada/usada aunque la petición fallara (error del proveedor de IA). */
  conversationId?: number | string;
  /** Texto `error` devuelto por el backend (solo si es string). */
  backendError?: string;

  constructor(status: number, message: string, conversationId?: number | string, backendError?: string) {
    super(message);
    this.name = 'AssistantHttpError';
    this.status = status;
    this.conversationId = conversationId;
    this.backendError = backendError;
  }
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<Response> {
  const token = Cookies.get('authToken');
  if (!token) {
    window.location.href = '/login';
    throw new Error('No auth token');
  }

  const response = await fetch(`${BASE_URL_API}/api/assistant/${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 401) {
    Cookies.remove('authToken');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    // 403 aquí puede ser "no es admin" o "suscripción inactiva": no cerrar sesión.
    const body = await response.json().catch(() => ({}));
    const message = body?.error || body?.detail || `HTTP ${response.status}`;
    throw new AssistantHttpError(
      response.status,
      String(message),
      body?.conversation_id ?? undefined,
      typeof body?.error === 'string' && body.error.trim() ? body.error : undefined,
    );
  }
  return response;
}

export async function sendAssistantChat(
  message: string,
  conversationId?: number | string | null,
  signal?: AbortSignal,
): Promise<AssistantChatResponse> {
  const body: { message: string; conversation_id?: number | string } = { message };
  if (conversationId != null) body.conversation_id = conversationId;
  const data = (await (await request('chat/', { method: 'POST', body, signal })).json()) as AssistantChatResponse;
  if (!data || !Array.isArray(data.blocks) || data.conversation_id == null) {
    throw new Error('Invalid response');
  }
  return data;
}

export async function listConversations(signal?: AbortSignal): Promise<AssistantConversationSummary[]> {
  const data = await (await request('conversations/', { signal })).json();
  if (!Array.isArray(data)) throw new Error('Invalid response');
  return data;
}

export async function getConversation(id: number | string, signal?: AbortSignal): Promise<AssistantConversation> {
  const data = (await (await request(`conversations/${id}/`, { signal })).json()) as AssistantConversation;
  if (!data || !Array.isArray(data.messages)) throw new Error('Invalid response');
  return data;
}

export async function deleteConversation(id: number | string): Promise<void> {
  await request(`conversations/${id}/`, { method: 'DELETE' });
}

export async function listReports(signal?: AbortSignal): Promise<AssistantReport[]> {
  const data = await (await request('reports/', { signal })).json();
  if (!Array.isArray(data)) throw new Error('Invalid response');
  return data;
}

export async function createReport(name: string, prompt: string): Promise<AssistantReport> {
  return (await (await request('reports/', { method: 'POST', body: { name, prompt } })).json()) as AssistantReport;
}

export async function deleteReport(id: number | string): Promise<void> {
  await request(`reports/${id}/`, { method: 'DELETE' });
}

export async function runReport(id: number | string, signal?: AbortSignal): Promise<AssistantBlock[]> {
  const data = await (await request(`reports/${id}/run/`, { method: 'POST', signal })).json();
  if (!data || !Array.isArray(data.blocks)) throw new Error('Invalid response');
  return data.blocks as AssistantBlock[];
}

export async function setSchedule(id: number | string, input: AssistantScheduleInput): Promise<AssistantSchedule> {
  const data = (await (await request(`reports/${id}/schedule/`, { method: 'PUT', body: input })).json()) as AssistantSchedule;
  if (!data || typeof data !== 'object' || !data.frequency) throw new Error('Invalid response');
  return data;
}

export async function deleteSchedule(id: number | string): Promise<void> {
  await request(`reports/${id}/schedule/`, { method: 'DELETE' });
}
