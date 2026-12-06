'use strict';
// 输入解析：公司 / 岗位 / 关键词。纯规则，不调用任何接口。

const COMPANIES = [
  ['字节跳动', ['字节跳动', '字节', 'bytedance', '抖音', '今日头条', '飞书', 'tiktok']],
  ['腾讯', ['腾讯', '鹅厂', 'tencent', '微信', 'wxg', 'ieg', 'pcg', 'csig', 'teg', 'cdg']],
  ['小红书', ['小红书', 'xiaohongshu', 'rednote']],
  ['美团', ['美团', 'meituan', '大众点评', '点评']],
  ['阿里巴巴', ['阿里巴巴', '阿里', 'alibaba', '淘宝', '天猫', '蚂蚁']],
  ['百度', ['百度', 'baidu']],
  ['京东', ['京东', 'jd.com']],
  ['拼多多', ['拼多多', 'pdd', 'temu']],
  ['快手', ['快手', 'kuaishou']],
  ['网易', ['网易', 'netease']],
  ['华为', ['华为', 'huawei']],
  ['米哈游', ['米哈游', 'mihoyo']],
  ['知乎', ['知乎', 'zhihu']],
  ['滴滴', ['滴滴', 'didi']],
  ['哔哩哔哩', ['哔哩哔哩', 'b站', 'bilibili']],
  ['小米', ['小米', 'xiaomi']],
  ['大疆', ['大疆', 'dji']]
];

const ROLES = [
  ['产品经理', ['产品经理', '产品实习', '产品岗', '产品', 'pm', 'product manager']],
  ['数据分析', ['数据分析', '数据分析师', '商业分析', '数据科学', 'da', 'data analyst', 'ba']],
  ['算法', ['算法', '推荐算法', '机器学习', '深度学习', 'nlp', 'cv', '大模型', 'algorithm']],
  ['运营', ['运营', '内容运营', '用户运营', '新媒体', '社区运营', '活动运营', 'operation']],
  ['前端', ['前端', 'frontend', 'web前端']],
  ['后端', ['后端', '服务端', 'java', 'golang', 'backend']],
  ['测试', ['测试', 'qa', '测开']],
  ['设计', ['设计', '交互', 'ui', 'ux']],
  ['法务', ['法务', '合规', 'legal']],
  ['市场', ['市场', '品牌', 'marketing']],
  ['管培生', ['管培', '管理培训生']],
  ['人力资源', ['hr', 'hrbp', '人力', '招聘']]
];

const LEXICON = ['SQL', 'Python', 'Excel', 'Tableau', 'A/B 测试', 'AB测试', '指标体系', '留存', '增长', '用户增长', '推荐', '召回', '排序',
  '搜索', '广告', '商业化', '电商', '内容', '社区', '达人', '直播', '短视频', 'PRD', 'Axure', '原型', '用户研究', '需求分析', '竞品分析',
  '数据驱动', '机器学习', '深度学习', '大模型', 'LLM', 'Agent', 'RAG', 'PyTorch', 'Spark', 'Hive', '统计', '概率', '沟通', '英语', '跨部门',
  '项目管理', '策略', '活动策划', '文案', 'B端', 'C端', 'SaaS', '海外', '国际化'];

const ROLE_DEFAULT_KW = {
  '产品经理': ['需求判断', '数据指标', '产品分析', '项目深挖'],
  '数据分析': ['SQL', '指标体系', '业务分析', '统计/概率'],
  '算法': ['模型原理', '项目深挖', '手撕代码', '实验设计'],
  '运营': ['内容策略', '用户增长', '平台规则', '案例方案']
};

function findIn(text, table) {
  const t = ` ${text.toLowerCase()} `;
  let best = null;
  for (const [name, aliases] of table) {
    for (const a of aliases) {
      const al = a.toLowerCase();
      const isAscii = /^[a-z0-9 .]+$/.test(al);
      const hit = isAscii ? new RegExp(`(^|[^a-z])${al.replace('.', '\\.')}([^a-z]|$)`).test(t) : t.includes(al);
      if (hit) {
        const pos = t.indexOf(al);
        if (!best || pos < best.pos) best = { name, pos };
      }
    }
  }
  return best ? best.name : null;
}

function clean(s, max) {
  return String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function parseInput({ company, role, jd } = {}) {
  company = clean(company, 40);
  role = clean(role, 40);
  jd = clean(jd, 4000);
  const all = [company, role, jd].join(' ');
  const c = (company && findIn(company, COMPANIES)) || findIn(all, COMPANIES) || company || null;
  const r = (role && findIn(role, ROLES)) || findIn(all, ROLES) || role || null;
  const internship = /实习|intern/i.test(all);
  let keywords = [];
  if (jd) {
    for (const k of LEXICON) if (jd.toLowerCase().includes(k.toLowerCase()) && !keywords.includes(k)) keywords.push(k);
  }
  const fromJd = keywords.length > 0;
  if (!keywords.length && r && ROLE_DEFAULT_KW[r]) keywords = ROLE_DEFAULT_KW[r].slice();
  return { company: c, role: r, internship, keywords: keywords.slice(0, 8), keywordsFrom: fromJd ? 'jd' : (keywords.length ? 'role' : 'none'), rawCompany: company, rawRole: role, hasJd: !!jd };
}

module.exports = { parseInput };
