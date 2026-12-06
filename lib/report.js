'use strict';
// 把来源整理成统一的报告结构；简报用确定性模板生成（可选：直答改写）。

const THRESHOLD = { minSources: 3, minPoints: 4, minQuestions: 4 };

function cite(sources, id) {
  const i = sources.findIndex(s => s.id === id);
  return i >= 0 ? `[${i + 1}]` : '';
}

function uniqCites(sources, ids) {
  return [...new Set(ids)].map(id => cite(sources, id)).filter(Boolean).join('');
}

// 确定性模板简报：只拼接已整理好的要点，不新增任何事实。
function templateBrief(r) {
  const { parsed, sources, points, questions } = r;
  const pros = points.filter(p => p.side === 'pro');
  const cons = points.filter(p => p.side === 'con');
  const facts = points.filter(p => p.type === '事实').length;
  const opinions = points.length - facts;
  const mj = sources.filter(s => s.kind === '面经').length;
  const pj = sources.filter(s => s.kind === '评价').length;
  const rounds = [...new Set(questions.map(q => q.round))];
  const target = `${parsed.company || '该公司'} · ${parsed.role || '该岗位'}${parsed.internship ? '（实习）' : ''}`;
  const paras = [];
  paras.push(`本简报基于 ${sources.length} 个知乎公开来源（面经 ${mj} 个、公司评价 ${pj} 个、通用经验 ${sources.length - mj - pj} 个），共整理出 ${points.length} 条要点：事实 ${facts} 条、观点 ${opinions} 条。观点只代表答主个人经历，请结合原帖判断。`);
  if (pros.length) paras.push(`正面看，${target}：${pros.slice(0, 3).map(p => p.text.replace(/。$/, '') + cite(sources, p.src)).join('；')}。`);
  if (cons.length) paras.push(`需要留意的是：${cons.slice(0, 3).map(p => p.text.replace(/。$/, '') + cite(sources, p.src)).join('；')}。`);
  if (questions.length) {
    paras.push(`面试准备上，已从原帖中抽出 ${questions.length} 道题，覆盖${rounds.join('、')}${uniqCites(sources, questions.map(q => q.src))}。建议先按下方清单逐题准备，并把自己每段经历的背景、数据和反思写下来。`);
  }
  if (r.thin && r.thin.length) paras.push(`来源提醒：${r.thin.map(t => t.text).join(' ')}`);
  return { by: 'template', paragraphs: paras };
}

function computeThin(r, presetThin) {
  const thin = [];
  if (presetThin) for (const [k, v] of Object.entries(presetThin)) thin.push({ section: k, text: v });
  const mj = r.sources.filter(s => s.kind === '面经').length;
  if (!thin.find(t => t.section === 'questions') && r.questions.length < THRESHOLD.minQuestions)
    thin.push({ section: 'questions', text: `只找到 ${r.questions.length} 道可溯源的面试题，少于 ${THRESHOLD.minQuestions} 道，清单不完整。` });
  if (!thin.find(t => t.section === 'points') && r.points.length < THRESHOLD.minPoints)
    thin.push({ section: 'points', text: `只整理出 ${r.points.length} 条正反要点，不足以下结论。` });
  const qSrc = new Set(r.questions.map(q => q.src));
  if (r.questions.length && qSrc.size === 1 && !thin.find(t => t.section === 'questions'))
    thin.push({ section: 'questions', text: '面试题全部来自同一篇面经，只代表一位候选人的一次面试，代表性有限。' });
  if (r.sources.length < THRESHOLD.minSources)
    thin.push({ section: 'sources', text: `可用来源只有 ${r.sources.length} 个（少于 ${THRESHOLD.minSources} 个），请把结果当作线索而不是结论。` });
  if (mj === 0 && r.sources.length) thin.push({ section: 'sources', text: '没有找到该公司该岗位的专属面经，题目可能来自通用经验。' });
  return thin;
}

function buildFromPreset(preset, parsed) {
  const r = {
    parsed: { ...parsed, company: preset.company, role: preset.role, internship: parsed.internship || preset.internship, keywords: parsed.keywordsFrom === 'jd' ? parsed.keywords : preset.keywords },
    sources: preset.sources,
    points: preset.points,
    questions: preset.questions
  };
  r.thin = computeThin(r, preset.thin);
  r.brief = templateBrief(r);
  return r;
}

// ---------- 实时模式：把知乎搜索结果整理成要点 ----------
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const POS = /(成长|学到|氛围好|氛围不错|nice|友好|耐心|引导|扁平|福利|免费|mentor|导师|转正|offer|值得|推荐|开心|顺利|靠谱|大方|涨薪|弹性)/i;
const NEG = /(加班|压力|卷|内耗|裁员|凉了|挂了|拒信|傲慢|混乱|劝退|坑|996|熬夜|离职|累|难留|没有hc|没hc|画饼|PUA|甩锅|不推荐)/i;
const FACT = /(\d+\s*(轮|面|点|小时|分钟|天|周|月|年|道|题|%|k|w|万))|一面|二面|三面|四面|hr面|笔试|流程|问了|考了|手撕|时间线|base|薪资|HC/i;
const QWORD = /(如何|怎么|怎样|为什么|为何|什么|哪些|是否|介绍一下|讲一下|讲讲|谈谈|说说|设计|估算|分析|区别|对比|手撕|写一个|实现)/;

function splitSentences(text) {
  return strip(text).split(/(?<=[。！？!?；;])|\s(?=\d{1,2}[\.、．)])/).map(s => s.trim()).filter(s => s.length >= 6 && s.length <= 120);
}

function classifyLive(items, kindOf) {
  const sources = [], points = [], questions = [];
  const seen = new Set();
  for (const it of items) {
    if (!it || !it.Url || seen.has(it.ContentID || it.Url)) continue;
    seen.add(it.ContentID || it.Url);
    const id = `z${sources.length + 1}`;
    const kind = kindOf(it);
    sources.push({ id, kind, author: it.AuthorName || '知乎用户', desc: `知乎${it.ContentType === 'Article' ? '文章' : '回答'}：${strip(it.Title)}`, url: it.Url, votes: it.VoteUpCount || 0 });
    let pc = 0;
    for (const s of splitSentences(it.ContentText)) {
      const isQ = (/[？?]$/.test(s) || /^\d{1,2}[\.、．)]/.test(s)) && QWORD.test(s);
      if (isQ && kind === '面经' && questions.length < 15) {
        const round = (s.match(/(一面|二面|三面|四面|hr面|终面|笔试)/i) || [])[1] || '面试';
        questions.push({ round, src: id, q: s.replace(/^\d{1,2}[\.、．)]\s*/, '') });
        continue;
      }
      if (pc >= 2) continue;
      const pos = POS.test(s), neg = NEG.test(s);
      if (pos === neg) continue;
      points.push({ side: pos ? 'pro' : 'con', type: FACT.test(s) ? '事实' : '观点', src: id, text: `答主提到：${s}` });
      pc++;
    }
  }
  return { sources, points: points.slice(0, 14), questions };
}

function buildFromLive(parsed, mjItems, pjItems) {
  const mjIds = new Set(mjItems.map(i => i.ContentID || i.Url));
  const { sources, points, questions } = classifyLive([...mjItems, ...pjItems], it => (mjIds.has(it.ContentID || it.Url) ? '面经' : '评价'));
  const r = { parsed, sources, points, questions };
  r.thin = computeThin(r);
  r.brief = templateBrief(r);
  return r;
}

module.exports = { buildFromPreset, buildFromLive, templateBrief, computeThin };
