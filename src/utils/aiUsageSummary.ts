export interface UserAiUsage {
  user_id: string; user_email: string | null; status: string;
  prompt_tokens: number | null; completion_tokens: number | null; total_tokens: number | null;
}

export function summarizeAiUsage(rows: UserAiUsage[]) {
  const users = new Map<string, { email: string; calls: number; success: number; failed: number; tokens: number; unknown: number }>();
  for (const row of rows) {
    const item = users.get(row.user_id) ?? { email: row.user_email || 'Usuário sem e-mail', calls: 0, success: 0, failed: 0, tokens: 0, unknown: 0 };
    item.calls++;
    if (row.status === 'success') item.success++;
    if (row.status === 'error') item.failed++;
    if (row.total_tokens == null) item.unknown++; else item.tokens += row.total_tokens;
    users.set(row.user_id, item);
  }
  return [...users.entries()].map(([id, item]) => ({ id, ...item }));
}