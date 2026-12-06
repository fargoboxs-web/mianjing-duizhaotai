'use strict';
// 知乎开放平台服务端适配器（依据官方 zhihu-cli Skill 中 references/http-api.md）。
// 凭证：环境变量 ZHIHU_ACCESS_SECRET（在 https://developer.zhihu.com/profile 申请的 Access Secret）。
// 鉴权：Authorization: Bearer <Access Secret> + X-Request-Timestamp: <秒级 Unix 时间戳>。
// 凭证只在服务端使用，绝不下发到前端或写入日志。

const BASE = process.env.ZHIHU_API_BASE || 'https://developer.zhihu.com';
const TIMEOUT_MS = 12000;

function secret() {
  const s = process.env.ZHIHU_ACCESS_SECRET;
  return s && s.trim() ? s.trim() : null;
}

function headers() {
  return {
    Authorization: `Bearer ${secret()}`,
    'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/json'
  };
}

async function call(url, init = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, headers: headers(), signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    const code = (body && (body.Code ?? (body.error && body.error.code))) ?? '';
    const msg = (body && (body.Message || body.message || (body.error && body.error.message))) || '';
    if (!res.ok) throw new Error(`HTTP ${res.status} Code=${code} Message=${msg}`.trim());
    return body;
  } finally {
    clearTimeout(t);
  }
}

// 知乎搜索：GET /api/v1/content/zhihu_search?Query=&Count=（Count 最大 10）
// 返回 Data.Items[]：Title, ContentType, ContentID, ContentText, Url, VoteUpCount, CommentCount, AuthorName, EditTime, AuthorityLevel …
async function zhihuSearch(query, count = 10) {
  const u = new URL('/api/v1/content/zhihu_search', BASE);
  u.searchParams.set('Query', query);
  u.searchParams.set('Count', String(Math.min(10, count)));
  const body = await call(u.toString());
  if (body.Code !== 0) throw new Error(`zhihu_search Code ${body.Code} ${body.Message || ''}`);
  return (body.Data && body.Data.Items) || [];
}

// 直答：POST /v1/chat/completions，OpenAI 兼容；model 支持 zhida-fast-1p5 / zhida-thinking-1p5 / zhida-agent
async function zhida(messages, model = process.env.ZHIHU_ZHIDA_MODEL || 'zhida-fast-1p5') {
  const body = await call(new URL('/v1/chat/completions', BASE).toString(), {
    method: 'POST',
    body: JSON.stringify({ model, messages, stream: false })
  });
  const msg = body.choices && body.choices[0] && body.choices[0].message;
  if (!msg || !msg.content) throw new Error('zhida empty response');
  return msg.content;
}

module.exports = { secret, zhihuSearch, zhida };
