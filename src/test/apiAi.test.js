import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/ai.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
  return res;
}

describe('/api/ai serverless handler security & validation', () => {
  const originalKey = process.env.GROQ_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GROQ_API_KEY;
    } else {
      process.env.GROQ_API_KEY = originalKey;
    }
  });

  it('rejects non-POST methods, unknown tasks, and oversized payloads', async () => {
    const getRes = createMockRes();
    await handler({ method: 'GET' }, getRes);
    expect(getRes.statusCode).toBe(405);

    const badTaskRes = createMockRes();
    await handler({ method: 'POST', body: { task: 'hack_system', payload: {} } }, badTaskRes);
    expect(badTaskRes.statusCode).toBe(400);

    const bigRes = createMockRes();
    await handler(
      {
        method: 'POST',
        body: { task: 'hr_assistant', payload: { question: 'a'.repeat(30000), facts: {} } }
      },
      bigRes
    );
    expect(bigRes.statusCode).toBe(413);
  });

  it('never leaks GROQ_API_KEY on error and forwards content on success', async () => {
    process.env.GROQ_API_KEY = 'super-secret-groq-key-123';

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500
    });

    const errRes = createMockRes();
    await handler(
      {
        method: 'POST',
        body: {
          task: 'hr_assistant',
          payload: { question: "Who hasn't been reviewed?", facts: { total_employees: 20 } }
        }
      },
      errRes
    );
    expect(errRes.statusCode).toBe(502);
    expect(JSON.stringify(errRes.body)).not.toContain('super-secret-groq-key-123');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '15 employees have not been reviewed yet.' } }]
      })
    });

    const okRes = createMockRes();
    await handler(
      {
        method: 'POST',
        body: {
          task: 'hr_assistant',
          payload: { question: "Who hasn't been reviewed?", facts: { total_employees: 20 } }
        }
      },
      okRes
    );
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body).toEqual({ content: '15 employees have not been reviewed yet.' });
  });
});
