'use strict';
const { parseInput } = require('../lib/parse');
const { buildFromPreset, buildFromLive } = require('../lib/report');
const zhihu = require('../lib/zhihu');
const PRESETS = require('../data/presets.json').presets;

// 模式：DATA_MODE=demo 强制示例；否则有 ZHIHU_ACCESS_SECRET 即走实时，没有就走示例。
function safeErr(e) {
  return String((e && e.message) || e)
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .slice(0, 240);
}

function mode() {
  if (process.env.DATA_MODE === 'demo') return 'demo';
  return zhihu.secret() ? 'live' : 'demo';
}

// 简单缓存与限流（单实例内存）：同一查询 12 小时内不重复调用；每 IP 10 分钟最多 6 次实时查询；每实例每日上限。
const cache = new Map();
const TTL = 12 * 3600 * 1000;
const ipHits = new Map();
let day = '', dayCount = 0, zhidaCount = 0;
const DAILY_CAP = Number(process.env.LIVE_DAILY_CAP || 80);
const ZHIDA_CAP = Number(process.env.ZHIDA_DAILY_CAP || 30);

function allow(ip) {
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; dayCount = 0; zhidaCount = 0; }
  if (dayCount >= DAILY_CAP) return false;
  const arr = (ipHits.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (arr.length >= 6) return false;
  arr.push(now); ipHits.set(ip, arr); dayCount++;
  return true;
}

function matchPreset(p, id) {
  if (id) return PRESETS.find(x => x.id === id) || null;
  return PRESETS.find(x => x.company === p.company && x.role === p.role) || null;
}

async function liveReport(p) {
  // 未实名账号每日免费搜索额度很低，且并发易触发 30001。每次新查询只调用 1 次知乎搜索。
  const role = p.role || '';
  const items = await zhihu.zhihuSearch(`${p.company} ${role} 面经 工作体验`.trim(), 10);
  const isMj = it => /面经|面试|笔试|一轮|二面|三面|四面|hr面/.test(`${it.Title || ''} ${it.ContentText || ''}`);
  const mj = items.filter(isMj);
  const pj = items.filter(it => !isMj(it));
  const r = buildFromLive(p, mj.length ? mj : items, pj);
  if (process.env.ZHIHU_USE_ZHIDA !== '0' && zhidaCount < ZHIDA_CAP && r.sources.length >= 2) {
    try {
      zhidaCount++;
      const list = r.sources.map((s, i) => `[${i + 1}] ${s.desc}`).join('\n');
      const pts = r.points.map(x => `- (${x.side === 'pro' ? '正' : '反'}/${x.type}) ${x.text} [${r.sources.findIndex(s => s.id === x.src) + 1}]`).join('\n');
      const text = await zhihu.zhida([{ role: 'user', content: `你是求职调研助手。只根据下面的知乎来源和要点，为「${p.company} ${role}」写一份不超过 250 字的中文调研简报，分 3 段（正面、风险、面试准备），每句话末尾用 [序号] 标出处；来源里没有的信息不要写，来源不足时直接说明。\n来源：\n${list}\n要点：\n${pts}` }]);
      r.brief = { by: 'zhida', paragraphs: text.split(/\n+/).map(s => s.trim()).filter(Boolean) };
    } catch (e) { /* 直答失败时保留模板简报 */ }
  }
  return r;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  const m = mode();
  if (q.status) return res.status(200).send(JSON.stringify({ mode: m, secretLen: zhihu.secret() ? zhihu.secret().length : 0, presets: PRESETS.map(p => ({ id: p.id, label: p.label, company: p.company, role: p.role })) }));

  const parsed = parseInput({ company: q.company, role: q.role, jd: q.jd });
  if (!q.preset && !parsed.company) {
    return res.status(200).send(JSON.stringify({ ok: false, mode: m, parsed, error: '没认出公司名。请填写公司，或在职位描述里写明公司。' }));
  }
  const forceDemo = m === 'demo' || q.demo === '1' || !!q.preset;
  if (forceDemo) {
    const preset = matchPreset(parsed, q.preset);
    if (!preset) {
      return res.status(200).send(JSON.stringify({ ok: true, mode: 'demo', matched: false, parsed,
        report: null,
        notice: `示例模式只收录了 ${PRESETS.length} 组示例（${PRESETS.map(p => p.label).join('、')}）。「${parsed.company}${parsed.role ? ' · ' + parsed.role : ''}」暂无整理好的来源，我们不会凭空生成结论。接入知乎开放平台后即可实时检索。` }));
    }
    return res.status(200).send(JSON.stringify({ ok: true, mode: 'demo', matched: true, presetId: preset.id, report: buildFromPreset(preset, parsed) }));
  }

  const key = `${parsed.company}|${parsed.role}|${parsed.internship}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return res.status(200).send(JSON.stringify({ ok: true, mode: 'live', cached: true, report: hit.r }));
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown';
  if (!allow(ip)) return res.status(429).send(JSON.stringify({ ok: false, mode: 'live', error: '查询太频繁了，请稍后再试（我们遵守知乎开放平台的调用规范）。' }));
  try {
    const r = await liveReport(parsed);
    cache.set(key, { t: Date.now(), r });
    return res.status(200).send(JSON.stringify({ ok: true, mode: 'live', cached: false, report: r }));
  } catch (e) {
    const detail = safeErr(e);
    console.error('live_search_failed', detail);
    const preset = matchPreset(parsed);
    return res.status(200).send(JSON.stringify({ ok: !!preset, mode: 'demo', fallback: true, error: '实时检索暂时不可用，已切换到示例数据。', detail, report: preset ? buildFromPreset(preset, parsed) : null, parsed }));
  }
};
