// Mirrors backend/models/notice.py — keep in sync by hand.
export interface Deadline {
  title: string;
  date: string | null;
  time: string | null;
  venue: string;
  details: string;
}

export interface Clash {
  date: string;
  time: string | null;
  items: string[];
  note: string;
}

export interface Task {
  id: string;
  title: string;
  date: string | null;
  time: string | null;
  notes: string;
}

export interface Analysis {
  notice_id: string;
  title: string;
  detected_language: string;
  original_text: string;
  translation: string;
  summary: string;
  deadlines: Deadline[];
  rules: string[];
  clashes: Clash[];
  unclear_points: string[];
  tasks: Task[];
}

export interface AskRequest {
  notice_id: string;
  question: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AskResponse {
  answer: string;
  messages: ChatMessage[];
}

export interface TtsRequest {
  text: string;
}

export interface TtsResponse {
  audio_base64: string;
  content_type: string;
}

// Mirrors backend/models/github.py
export interface IssueTask {
  title: string;
  date: string | null;
  time: string | null;
  notes: string;
}

export interface GithubIssuesRequest {
  passcode: string;
  notice_title: string;
  tasks: IssueTask[];
}

export interface CreatedIssue {
  title: string;
  number: number;
  url: string;
  label: string | null;
}

export interface GithubIssuesResponse {
  repo: string;
  created: CreatedIssue[];
  failed: string[];
}

export interface GithubStatus {
  configured: boolean;
  repo: string | null;
}

// Notice history (backend/models/notice.py)
export interface PlanState {
  tasks: Task[];
  done_ids: string[];
  approved: boolean;
}

export interface NoticeSummary {
  notice_id: string;
  title: string;
  created_at: string;
  task_count: number;
  done_count: number;
  next_date: string | null;
  approved: boolean;
}

export interface NoticeDetail {
  analysis: Analysis;
  plan: PlanState;
  messages: ChatMessage[];
  created_at: string;
}
