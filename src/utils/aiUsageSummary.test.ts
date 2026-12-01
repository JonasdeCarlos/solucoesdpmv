import { expect, it } from 'vitest';
import { summarizeAiUsage } from './aiUsageSummary';
it('separa consumo por usuário e não trata tokens desconhecidos como consumo zero', () => {
  const rows = summarizeAiUsage([
    { user_id: 'a', user_email: 'a@example.com', status: 'success', prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
    { user_id: 'a', user_email: 'a@example.com', status: 'error', prompt_tokens: null, completion_tokens: null, total_tokens: null },
    { user_id: 'b', user_email: 'b@example.com', status: 'success', prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  ]);
  expect(rows[0]).toMatchObject({ calls: 2, tokens: 120, unknown: 1, failed: 1 });
  expect(rows[1]).toMatchObject({ calls: 1, tokens: 15, unknown: 0 });
});