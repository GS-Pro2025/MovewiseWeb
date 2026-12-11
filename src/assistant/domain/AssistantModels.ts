export type AssistantCell = string | number;

export interface AssistantTextBlock {
  type: 'text';
  content: string;
}

export interface AssistantTableBlock {
  type: 'table';
  title: string;
  columns: string[];
  rows: AssistantCell[][];
}

export interface AssistantKpiBlock {
  type: 'kpi';
  items: { label: string; value: AssistantCell }[];
}

export type AssistantChartType = 'bar' | 'line' | 'pie';

export interface AssistantChartBlock {
  type: 'chart';
  title: string;
  chart_type: AssistantChartType;
  x_key: string;
  series: { key: string; label: string }[];
  data: Record<string, string | number>[];
}

export interface AssistantHeaderBlock {
  type: 'header';
  title: string;
  start_date: string | null;
  end_date: string | null;
}

export type AssistantBlock =
  | AssistantHeaderBlock
  | AssistantTextBlock
  | AssistantTableBlock
  | AssistantKpiBlock
  | AssistantChartBlock;

export interface AssistantChatResponse {
  conversation_id: number | string;
  message_id: number | string;
  blocks: AssistantBlock[];
}

export interface AssistantConversationSummary {
  id: number | string;
  title: string;
  updated_at: string;
}

export interface AssistantServerMessage {
  id: number | string;
  role: 'user' | 'assistant';
  content?: string;
  blocks?: AssistantBlock[];
  created_at: string;
}

export interface AssistantConversation {
  id: number | string;
  title: string;
  messages: AssistantServerMessage[];
}

export interface AssistantReport {
  id: number | string;
  name: string;
  prompt: string;
  created_at: string;
  schedule?: AssistantSchedule | null;
}

export type AssistantScheduleFrequency = 'daily' | 'weekly' | 'monthly';

/** Programación de envío por email de un informe (weekday: lunes=0). */
export interface AssistantSchedule {
  frequency: AssistantScheduleFrequency;
  weekday: number | null;
  day_of_month: number | null;
  hour: number;
  timezone: string;
  enabled: boolean;
  last_sent_at: string | null;
  next_run_at: string | null;
  last_error: string | null;
}

export interface AssistantScheduleInput {
  frequency: AssistantScheduleFrequency;
  weekday?: number;
  day_of_month?: number;
  hour: number;
  timezone: string;
  enabled?: boolean;
}

/** Mensaje en la UI. */
export interface AssistantUiMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  blocks?: AssistantBlock[];
  error?: boolean;
  createdAt?: string;
}
