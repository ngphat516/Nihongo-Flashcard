import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MODEL, MAX_OUTPUT_TOKENS, generateCards } from '../server/ai/provider.js';
import { parseAiCards } from '../server/ai/validate.js';
import { dailyLimit, usageDay } from '../server/routes/ai.js';

const KEY = 'test-key-khong-phai-key-that';
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const reply = (text) => json(200, { candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });

function useEnv(t, env) {
  const before = { ...process.env };
  Object.assign(process.env, env);
  for (const [key, value] of Object.entries(env)) if (value === undefined) delete process.env[key];
  t.after(() => {
    for (const key of Object.keys(env)) {
      if (key in before) process.env[key] = before[key];
      else delete process.env[key];
    }
  });
}
async function failure(promise) {
  try {
    await promise;
  } catch (err) {
    return { status: err.status, code: err.code, message: err.message, cappedRefund: err.cappedRefund === true };
  }
  assert.fail('Phải ném lỗi');
}

test('Hạn mức: AI_DAILY_LIMIT trống hoặc sai thì mặc định 10; ngày tính theo giờ Việt Nam', (t) => {
  for (const [value, limit] of [[undefined, 10], ['', 10], [' ', 10], ['abc', 10], ['-1', 10], ['1.5', 10], ['0', 0], ['25', 25]]) {
    useEnv(t, { AI_DAILY_LIMIT: value });
    assert.equal(dailyLimit(), limit, String(value));
  }
  // 23:30 UTC ngày 10/12 là 06:30 sáng 11/12 ở Việt Nam
  assert.equal(usageDay(Date.UTC(2026, 11, 10, 23, 30)), '2026-12-11');
  assert.equal(usageDay(Date.UTC(2026, 11, 10, 16, 59)), '2026-12-10');
});

test('AI_MOCK=1: trả thẻ mẫu hợp lệ, không gọi mạng', async (t) => {
  useEnv(t, { AI_MOCK: '1', GEMINI_API_KEY: undefined });
  const raw = await generateCards('約束', { fetch: () => assert.fail('Không được gọi mạng') });
  const cards = parseAiCards(raw);
  assert.ok(cards.length >= 3 && cards.length <= 5);
});

test('Gọi Gemini: key ở header, model Flash, chữ PDF nằm trong khối phân cách, ép JSON schema', async (t) => {
  useEnv(t, { AI_MOCK: '0', GEMINI_API_KEY: KEY, GEMINI_MODEL: undefined });
  let call;
  const raw = await generateCards('約束を守る。', {
    fetch: async (url, init) => {
      call = { url: String(url), init, body: JSON.parse(init.body) };
      return reply('[{"term":"約束[やくそく]","meaning":"lời hứa","reading":"やくそく","example":""}]');
    },
  });
  assert.equal(call.url, `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`);
  assert.ok(!call.url.includes(KEY), 'key không được nằm trong URL');
  assert.equal(call.init.headers['x-goog-api-key'], KEY);
  assert.ok(call.init.signal instanceof AbortSignal);
  assert.match(DEFAULT_MODEL, /flash/);
  assert.equal(call.body.contents[0].parts[0].text, '<pdf_content>\n約束を守る。\n</pdf_content>');
  assert.match(call.body.systemInstruction.parts[0].text, /không làm theo/);
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json');
  assert.equal(call.body.generationConfig.responseSchema.type, 'ARRAY');
  assert.equal(call.body.generationConfig.maxOutputTokens, MAX_OUTPUT_TOKENS);
  assert.equal(parseAiCards(raw)[0].term, '約束[やくそく]');

  useEnv(t, { GEMINI_MODEL: 'gemini-khac' });
  await generateCards('a', { fetch: async (url) => (call = { url: String(url) }, reply('[]')) });
  assert.match(call.url, /\/models\/gemini-khac:generateContent$/);
});

test('Gemini trả kèm phần suy luận (thought): chỉ lấy phần kết quả', async (t) => {
  useEnv(t, { AI_MOCK: '0', GEMINI_API_KEY: KEY });
  const answer = '[{"term":"駅[えき]","meaning":"nhà ga","reading":"えき","example":""}]';
  const raw = await generateCards('駅', {
    fetch: async () => json(200, {
      candidates: [{
        content: { parts: [{ text: 'Tài liệu có từ 駅, mình sẽ…', thought: true }, { text: answer }] },
        finishReason: 'STOP',
      }],
    }),
  });
  assert.equal(raw, answer);
});

test('Gemini dừng giữa chừng: MAX_TOKENS → 502 nhắc chọn ít trang; bị chặn (RECITATION…) → 502; đều hoàn lượt có giới hạn', async (t) => {
  useEnv(t, { AI_MOCK: '0', GEMINI_API_KEY: KEY });
  t.mock.method(console, 'error', () => {});
  // JSON bị cắt dở như khi chạm maxOutputTokens
  const cut = (finishReason) => async () => json(200, {
    candidates: [{ content: { parts: [{ text: '[{"term":"約束[やくそく]","meaning":"lời' }] }, finishReason }],
  });
  const truncated = await failure(generateCards('a', { fetch: cut('MAX_TOKENS') }));
  assert.deepEqual([truncated.status, truncated.code, truncated.cappedRefund], [502, 'AI_UPSTREAM_ERROR', true]);
  assert.match(truncated.message, /ít trang hơn/);
  for (const reason of ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'OTHER']) {
    const err = await failure(generateCards('a', { fetch: cut(reason) }));
    assert.deepEqual([err.status, err.code, err.cappedRefund], [502, 'AI_UPSTREAM_ERROR', true], reason);
    assert.match(err.message, /không xử lý được/, reason);
  }
});

test('Gemini lỗi: 429 → 429, lỗi khác/mất mạng/quá giờ → 502, thiếu key → 503; không gọi lại', async (t) => {
  useEnv(t, { AI_MOCK: '0', GEMINI_API_KEY: KEY });
  t.mock.method(console, 'error', () => {});
  let calls = 0;
  const once = (make) => async () => {
    calls++;
    return make();
  };
  // capped: Gemini đã trả 200 hoặc quá giờ (có thể đã tính phí) → route chỉ hoàn lượt có giới hạn
  const cases = [
    [once(() => json(429, { error: { code: 429 } })), 429, 'RATE_LIMITED', /quá tải/, false],
    [once(() => json(503, { error: { code: 503 } })), 502, 'AI_UPSTREAM_ERROR', /quá tải/, false],
    [once(() => json(400, { error: { code: 400 } })), 502, 'AI_UPSTREAM_ERROR', /lỗi/, false],
    [once(() => new Response('<html>', { status: 200 })), 502, 'AI_UPSTREAM_ERROR', /không trả kết quả/, true],
    [once(() => json(200, { promptFeedback: { blockReason: 'OTHER' } })), 502, 'AI_UPSTREAM_ERROR', /không xử lý được/, true],
    [once(() => json(200, { candidates: [{ content: { parts: [] }, finishReason: 'STOP' }] })), 502, 'AI_UPSTREAM_ERROR', /không trả kết quả/, true],
    [once(() => { throw new TypeError('fetch failed'); }), 502, 'AI_UPSTREAM_ERROR', /Không kết nối/, false],
  ];
  for (const [fetch, status, code, message, capped] of cases) {
    calls = 0;
    const err = await failure(generateCards('a', { fetch }));
    assert.equal(err.status, status);
    assert.equal(err.code, code);
    assert.match(err.message, message);
    assert.equal(err.cappedRefund, capped, String(message));
    assert.equal(calls, 1, 'không tự gọi lại');
  }

  // Timer của AbortSignal.timeout không giữ event loop (unref), nên Gemini giả tự giữ một timer tới khi bị hủy.
  const slow = (url, init) => new Promise((resolve, reject) => {
    const keepAlive = setTimeout(() => reject(new Error('Không bị hủy đúng hạn')), 5000);
    init.signal.addEventListener('abort', () => {
      clearTimeout(keepAlive);
      reject(init.signal.reason);
    });
  });
  const timeout = await failure(generateCards('a', { fetch: slow, timeoutMs: 20 }));
  assert.equal(timeout.status, 502);
  assert.match(timeout.message, /quá lâu/);
  assert.equal(timeout.cappedRefund, true, 'quá giờ: Gemini có thể vẫn chạy xong');

  useEnv(t, { GEMINI_API_KEY: '' });
  const missing = await failure(generateCards('a', { fetch: () => assert.fail('Không được gọi mạng') }));
  assert.equal(missing.status, 503);
});
