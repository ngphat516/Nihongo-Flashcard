import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { postgresUnavailable } from '../helpers/postgres.js';
import { database, deck, serve, USER_A, USER_B } from './helpers.js';

const skip = await postgresUnavailable();
const GEMINI = 'https://generativelanguage.googleapis.com/';
const cardsBody = (changes = {}) => ({ method: 'POST', body: { text: '約束を守る。駅の前で会う。', ...changes } });

/** Thay Gemini bằng hàm giả; request tới server test vẫn đi qua fetch thật. */
function fakeGemini(t, respond) {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = (url, init) => {
    if (!String(url).startsWith(GEMINI)) return realFetch(url, init);
    calls.push(JSON.parse(init.body));
    return respond();
  };
  t.after(() => { globalThis.fetch = realFetch; });
  return calls;
}
const geminiText = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
  { status: 200, headers: { 'Content-Type': 'application/json' } });

test('API AI: không đăng nhập → 401, production bỏ qua X-Dev-User; mã AI và migration không công khai', async t => {
  process.env.NODE_ENV = 'production';
  process.env.DEV_AUTH = '1';
  const request = await serve(t);
  for (const user of [USER_A, null]) {
    assert.equal((await request('/api/ai/cards', { user, ...cardsBody() })).status, 401);
    assert.equal((await request('/api/ai/usage', { user })).status, 401);
  }
  for (const path of ['/server/ai/provider.js', '/server/ai/prompt.js', '/server/routes/ai.js',
    '/db/migrations/002_ai_usage.sql', '/node_modules/pdfjs-dist/package.json', '/vendor/pdfjs/pdf.mjs',
    '/vendor/pdfjs/../../package.json', '/vendor/pdfjs/cmaps/khong-co.bcmap', '/vendor/pdfjs/cmaps/LICENSE']) {
    assert.equal((await request(path)).status, 404, path);
  }
  for (const path of ['/vendor/pdfjs/pdf.min.mjs', '/vendor/pdfjs/pdf.worker.min.mjs']) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), /javascript/, path);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
  assert.equal((await request('/vendor/pdfjs/cmaps/UniJIS-UCS2-H.bcmap')).status, 200);
});

test('API AI: tạo thẻ (AI_MOCK), kiểm tra chữ và deckId của 2 user, trừ lượt', { skip }, async t => {
  const { request } = await database(t);
  process.env.AI_MOCK = '1';
  process.env.AI_DAILY_LIMIT = '5';
  const mine = deck();
  assert.equal((await request('/api/decks/' + mine.id, { method: 'PUT', body: mine })).status, 200);

  assert.deepEqual((await request('/api/ai/usage')).body, { limit: 5, remaining: 5 });
  const created = await request('/api/ai/cards', cardsBody());
  assert.equal(created.status, 200);
  assert.ok(created.body.cards.length >= 3);
  for (const card of created.body.cards) {
    assert.deepEqual(Object.keys(card).sort(), ['example', 'meaning', 'reading', 'term']);
  }
  assert.equal(created.body.remaining, 4);
  assert.equal((await request('/api/ai/cards', cardsBody({ deckId: mine.id }))).body.remaining, 3);
  // Kết quả AI không được lưu thẳng vào bộ
  assert.equal((await request('/api/cards?deckId=' + mine.id)).body.items.length, 0);

  const bad = [
    [{ text: '' }, 400], [{ text: '   ' }, 400], [{ text: 42 }, 400], [{ text: null }, 400],
    [{ text: 'あ'.repeat(20001) }, 400], [{ deckId: 'abc' }, 400], [{ deckId: randomUUID() }, 404],
  ];
  for (const [changes, status] of bad) {
    const response = await request('/api/ai/cards', cardsBody(changes));
    assert.equal(response.status, status, JSON.stringify(changes).slice(0, 40));
    assert.equal(typeof response.body.error.message, 'string');
  }
  assert.equal((await request('/api/ai/cards', cardsBody({ text: 'あ'.repeat(20000) }))).status, 200);
  // User B không dùng được bộ của user A, và có hạn mức riêng
  assert.equal((await request('/api/ai/cards', { user: USER_B, ...cardsBody({ deckId: mine.id }) })).status, 404);
  assert.deepEqual((await request('/api/ai/usage', { user: USER_B })).body, { limit: 5, remaining: 5 });
  // Lỗi kiểm tra đầu vào không trừ lượt
  assert.deepEqual((await request('/api/ai/usage')).body, { limit: 5, remaining: 2 });
});

test('API AI: hết lượt → 429, gửi đồng thời không vượt hạn mức', { skip }, async t => {
  const { request } = await database(t);
  process.env.AI_MOCK = '1';
  process.env.AI_DAILY_LIMIT = '3';
  const replies = await Promise.all(Array.from({ length: 6 }, () => request('/api/ai/cards', cardsBody())));
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 200, 200, 429, 429, 429]);
  const limited = replies.find((r) => r.status === 429);
  assert.equal(limited.body.error.code, 'RATE_LIMITED');
  assert.match(limited.body.error.message, /hết 3 lượt/);
  assert.deepEqual((await request('/api/ai/usage')).body, { limit: 3, remaining: 0 });
  assert.equal((await request('/api/ai/cards', { user: USER_B, ...cardsBody() })).status, 200);

  process.env.AI_DAILY_LIMIT = '0';
  assert.equal((await request('/api/ai/cards', { user: USER_B, ...cardsBody() })).status, 429);
});

test('API AI: Gemini 429 hoặc lỗi thì hoàn lượt, bị cắt thì hoàn có giới hạn; sai định dạng thì 502 và vẫn tính lượt', { skip }, async t => {
  const { request } = await database(t);
  t.mock.method(console, 'error', () => {});
  process.env.AI_MOCK = '0';
  process.env.GEMINI_API_KEY = 'test-key-khong-phai-key-that';
  process.env.AI_DAILY_LIMIT = '5';
  let next;
  const calls = fakeGemini(t, () => next());

  next = () => new Response('{}', { status: 429 });
  const busy = await request('/api/ai/cards', cardsBody());
  assert.equal(busy.status, 429);
  assert.equal(busy.body.error.message, 'AI đang quá tải, vui lòng thử lại sau.');
  next = () => { throw new TypeError('fetch failed'); };
  assert.equal((await request('/api/ai/cards', cardsBody())).status, 502);
  assert.deepEqual((await request('/api/ai/usage')).body, { limit: 5, remaining: 5 });

  // Bị cắt vì chạm maxOutputTokens: JSON dở, không đưa cho validate.js mà báo lỗi và hoàn lượt. Gemini có thể đã
  // tính phí nên chỉ hoàn MAX_CAPPED_REFUNDS (3) lần mỗi ngày; lần thứ 4 vẫn trừ lượt.
  next = () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '[{"term":"約束[やくそく]","meaning":"lời' }] }, finishReason: 'MAX_TOKENS' }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  for (const remaining of [5, 5, 5, 4]) {
    const truncated = await request('/api/ai/cards', cardsBody());
    assert.equal(truncated.status, 502);
    assert.match(truncated.body.error.message, /ít trang hơn/);
    assert.deepEqual((await request('/api/ai/usage')).body, { limit: 5, remaining });
  }
  // Hết lần hoàn có giới hạn: Gemini chưa chạy (mất kết nối) thì vẫn hoàn
  next = () => { throw new TypeError('fetch failed'); };
  assert.equal((await request('/api/ai/cards', cardsBody())).status, 502);
  assert.deepEqual((await request('/api/ai/usage')).body, { limit: 5, remaining: 4 });

  next = () => geminiText('Xin lỗi, tôi không thể <script>alert(1)</script>');
  const broken = await request('/api/ai/cards', cardsBody());
  assert.equal(broken.status, 502);
  assert.equal(broken.body.error.code, 'AI_UPSTREAM_ERROR');
  assert.deepEqual((await request('/api/ai/usage')).body, { limit: 5, remaining: 3 });

  next = () => geminiText(JSON.stringify([
    { term: '<script>alert(1)</script>', meaning: 'x', reading: '', example: '' },
    { term: '約束[やくそく]', meaning: 'lời hứa', reading: 'やくそく', example: '' },
  ]));
  const ok = await request('/api/ai/cards', cardsBody());
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.cards.map((c) => c.term), ['約束[やくそく]']);
  assert.equal(ok.body.remaining, 2);
  assert.equal(calls.length, 9, 'mỗi request gọi Gemini đúng một lần');
  assert.ok(calls.every((body) => body.contents[0].parts[0].text.includes('<pdf_content>')));
});
