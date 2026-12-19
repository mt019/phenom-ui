export function escapeHtml(text: unknown): string;
export function snippetHtml(
  text: unknown,
  options?: {
    at?: number | null;
    length?: number;
    terms?: string[];
    width?: number;
    context?: number | null;
    ellipsis?: string;
  },
): string;
export function markHtml(text: unknown, terms?: string[]): string;
