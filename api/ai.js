const ALLOWED_TASKS = new Set([
  'feedback_check',
  'trend_summary',
  'improvement_actions',
  'hr_assistant'
]);

const MAX_PAYLOAD_BYTES = 24 * 1024;
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'llama-3.3-70b-versatile';
const SERVER_TIMEOUT_MS = 13500;

function isValidScore(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

function buildMessages(task, payload) {
  if (task === 'feedback_check') {
    const { output_quality, attendance, teamwork, comment } = payload || {};
    if (
      !isValidScore(output_quality) ||
      !isValidScore(attendance) ||
      !isValidScore(teamwork) ||
      typeof comment !== 'string' ||
      comment.trim().length < 20 ||
      comment.trim().length > 1000
    ) {
      return { error: 'Invalid feedback_check payload.' };
    }

    return {
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content:
            'You are an HR feedback quality reviewer for Crystal Group. Compare numeric scores (1-5) with the manager comment. Check if the tone contradicts the scores or if the comment is vague/non-actionable. Respond ONLY with valid JSON matching exactly: {"consistent": boolean, "issue": string, "suggestion": string, "improved_comment": string}. Keep improved_comment between 20 and 1000 characters, specific, constructive, and aligned with the scores.'
        },
        {
          role: 'user',
          content: JSON.stringify({
            scores: { output_quality, attendance, teamwork },
            comment: comment.trim()
          })
        }
      ]
    };
  }

  if (task === 'trend_summary') {
    const reviews = payload?.reviews;
    if (!Array.isArray(reviews) || reviews.length === 0 || reviews.length > 3) {
      return { error: 'Invalid trend_summary payload.' };
    }

    return {
      jsonMode: false,
      messages: [
        {
          role: 'system',
          content:
            'You are a supportive performance coach at Crystal Group. Summarize the employee\'s last 1 to 3 monthly reviews in 3-4 plain-English sentences: state what improved, what declined or needs attention, and one concrete next step. Use only the provided review data.'
        },
        {
          role: 'user',
          content: JSON.stringify({ reviews })
        }
      ]
    };
  }

  if (task === 'improvement_actions') {
    const { employee_name, month, output_quality, attendance, teamwork, comment } = payload || {};
    if (
      typeof employee_name !== 'string' ||
      typeof month !== 'string' ||
      !isValidScore(output_quality) ||
      !isValidScore(attendance) ||
      !isValidScore(teamwork) ||
      typeof comment !== 'string'
    ) {
      return { error: 'Invalid improvement_actions payload.' };
    }

    return {
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content:
            'You are an HR coaching advisor. Given a low monthly performance review (average <= 2.5), return ONLY valid JSON: {"actions": ["action 1", "action 2", "action 3"]} with exactly 3 specific, practical, supportive 1-sentence improvement actions tailored to the scores and comment.'
        },
        {
          role: 'user',
          content: JSON.stringify({
            employee_name,
            month,
            scores: { output_quality, attendance, teamwork },
            comment: comment.slice(0, 1000)
          })
        }
      ]
    };
  }

  if (task === 'hr_assistant') {
    const { question, facts } = payload || {};
    if (
      typeof question !== 'string' ||
      question.trim().length < 3 ||
      question.trim().length > 300 ||
      !facts ||
      typeof facts !== 'object'
    ) {
      return { error: 'Invalid hr_assistant payload.' };
    }

    return {
      jsonMode: false,
      messages: [
        {
          role: 'system',
          content:
            'You are Crystal Pulse\'s HR analytics assistant. Answer the manager\'s question using ONLY the precomputed JSON facts provided. Never invent employees, scores, or numbers. If the facts do not contain an answer, say so clearly. Keep the answer concise and factual.'
        },
        {
          role: 'user',
          content: JSON.stringify({ question: question.trim(), facts })
        }
      ]
    };
  }

  return { error: 'Unsupported task.' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_PAYLOAD_BYTES) {
      return res.status(413).json({ error: 'Request payload is too large.' });
    }
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Invalid request body.' });
  }

  const serializedLength = Buffer.byteLength(JSON.stringify(body), 'utf8');
  if (serializedLength > MAX_PAYLOAD_BYTES) {
    return res.status(413).json({ error: 'Request payload exceeds size limit.' });
  }

  const { task, payload } = body;
  if (typeof task !== 'string' || !ALLOWED_TASKS.has(task)) {
    return res.status(400).json({ error: 'Unsupported AI task.' });
  }

  const built = buildMessages(task, payload);
  if (built.error) {
    return res.status(400).json({ error: built.error });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'AI service is not configured on the server.' });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SERVER_TIMEOUT_MS);

  try {
    const groqBody = {
      model: GROQ_MODEL,
      messages: built.messages,
      temperature: 0.2,
      max_tokens: 600
    };

    if (built.jsonMode) {
      groqBody.response_format = { type: 'json_object' };
    }

    const upstream = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(groqBody),
      signal: controller.signal
    });

    if (!upstream.ok) {
      return res.status(502).json({
        error: 'The AI provider returned an error. Please try again shortly.'
      });
    }

    const result = await upstream.json();
    const content = result?.choices?.[0]?.message?.content;

    if (typeof content !== 'string' || !content.trim()) {
      return res.status(502).json({
        error: 'The AI provider returned an empty response. Please try again.'
      });
    }

    return res.status(200).json({ content });
  } catch (err) {
    if (err?.name === 'AbortError') {
      return res.status(504).json({ error: 'AI provider timed out. Please retry.' });
    }
    return res.status(502).json({ error: 'Unable to reach AI provider right now.' });
  } finally {
    clearTimeout(timeoutId);
  }
}
