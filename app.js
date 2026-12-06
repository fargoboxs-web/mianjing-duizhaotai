(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var busy = false, tab = 'cr', lastKey = '', siteMode = '';

  document.querySelectorAll('.tab').forEach(function (b) {
    b.addEventListener('click', function () {
      tab = b.dataset.tab;
      document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('active', x === b); });
      document.querySelectorAll('.pane').forEach(function (p) { p.hidden = p.dataset.pane !== tab; });
    });
  });

  function setStatus(html, err) {
    var s = $('#status');
    if (!html) { s.hidden = true; return; }
    s.hidden = false; s.className = 'status' + (err ? ' err' : ''); s.innerHTML = html;
  }

  function api(params) {
    var qs = Object.keys(params).filter(function (k) { return params[k]; }).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    if (memo[qs]) return Promise.resolve(memo[qs]);
    return fetch('/api/research?' + qs).then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok) memo[qs] = j; return j; });
  }
  var memo = {};

  // 把直答可能留下的 Markdown 转成干净的 HTML：粗体保留，去掉裸星号和标题井号。
  function briefHtml(s) {
    var t = esc(s).replace(/\r\n/g, '\n').trim();
    t = t.replace(/^#{1,6}\s+/gm, '');
    t = t.replace(/^[ \t]*[-*][ \t]+/gm, '');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    t = t.replace(/(^|[\s（(「『])\*([^*\n]{1,80})\*(?=[\s）)」』.,。，；;:：!！?？]|$)/g, '$1<strong>$2</strong>');
    t = t.replace(/`([^`]+)`/g, '$1');
    t = t.replace(/[*#]{2,}/g, '');
    t = t.replace(/(^|\s)[*#](\s|$)/g, '$1$2');
    t = t.replace(/\[(\d+)\]/g, function (_, n) { return '<sup><a href="#src-' + n + '">[' + n + ']</a></sup>'; });
    return t;
  }

  function briefBlock(p) {
    var html = briefHtml(p);
    var plain = html.replace(/<[^>]+>/g, '').trim();
    if (!plain) return '';
    if (/^<strong>[^<]{1,20}<\/strong>$/.test(html)) return '<p class="brief-h">' + html + '</p>';
    return '<p>' + html + '</p>';
  }

  function run(params) {
    var key = JSON.stringify(params);
    if (busy || key === lastKey && $('#out').innerHTML) return;
    busy = true; lastKey = key;
    $('#go').disabled = true;
    setStatus('<span class="spin"></span>正在检索知乎面经和公司评价…');
    $('#out').innerHTML = '';
    api(params).then(function (j) {
      if (!j.ok && !j.report) { setStatus(esc(j.error || '出错了，请稍后再试'), true); if (j.parsed) $('#out').innerHTML = '<div class="report">' + metaBar(j.parsed) + noPreset(j.notice) + '</div>'; return; }
      setStatus(j.error ? esc(j.error) : '');
      if (!j.report) { $('#out').innerHTML = '<div class="report">' + metaBar(j.parsed) + noPreset(j.notice) + '</div>'; return; }
      render(j);
      var el = $('#out');
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 64, behavior: 'smooth' });
    }).catch(function () { setStatus('网络异常，请稍后重试。', true); lastKey = ''; })
      .then(function () { busy = false; $('#go').disabled = false; });
  }

  function metaBar(p) {
    var kwLabel = p.keywordsFrom === 'jd' ? '从 JD 中识别' : '关键词';
    return '<div class="meta" id="sec-parsed">' +
      '<div class="kv"><span>公司</span><b>' + esc(p.company || '未识别') + '</b></div>' +
      '<div class="kv"><span>岗位</span><b>' + esc((p.role || '未识别') + (p.internship ? '（实习）' : '')) + '</b></div>' +
      '<div class="kv" style="flex:1"><span>' + kwLabel + '</span><div class="kws">' + (p.keywords || []).map(function (k) { return '<span class="kw">' + esc(k) + '</span>'; }).join('') + '</div></div>' +
      '</div>';
  }

  function noPreset(msg) {
    return '<div class="thin"><b>来源不足，暂不生成报告。</b> ' + esc(msg || '') + ' 可以先点上方的示例，看看完整报告长什么样。</div>';
  }

  function thinBox(thin, section) {
    var t = (thin || []).filter(function (x) { return !section || x.section === section; });
    if (!t.length) return '';
    return '<div class="thin">' + (t.length === 1 ? esc(t[0].text) : '<ul>' + t.map(function (x) { return '<li>' + esc(x.text) + '</li>'; }).join('') + '</ul>') + '</div>';
  }

  function render(j) {
    var r = j.report, S = r.sources;
    var idx = {}; S.forEach(function (s, i) { idx[s.id] = i + 1; });
    var srcLine = function (id) {
      var s = S[idx[id] - 1]; if (!s) return '';
      return '<span class="src"><a href="' + esc(s.url) + '" target="_blank" rel="noopener">[' + idx[id] + '] ' + esc(s.desc) + '</a> · ' + esc(s.author) + '</span>';
    };
    var pt = function (p) {
      return '<div class="pt"><span class="mark">' + esc(p.type) + '</span>' + esc(p.text) + srcLine(p.src) + '</div>';
    };
    var pros = r.points.filter(function (p) { return p.side === 'pro'; });
    var cons = r.points.filter(function (p) { return p.side === 'con'; });
    var isDemo = j.mode === 'demo' || !!j.presetId;
    var html = '<div class="report">';
    if (isDemo) {
      html += '<div class="notice">' + (j.fallback ? '实时检索暂不可用，已改用预先整理的示例。' : '示例数据') + ' · 要点为对公开帖的转述，链接可点开原帖核对。</div>';
    }
    html += metaBar(r.parsed);
    html += '<section class="sec" id="sec-cmp"><div class="sec-h"><h2>正反对照</h2><small>' + r.points.length + ' 条要点 · ' + S.length + ' 个来源</small></div>' +
      '<p class="legend">「事实」是可核对的陈述（流程、题目、时间）；「观点」是个人感受与判断。</p>' +
      thinBox(r.thin, 'points') +
      '<div class="cmp"><div class="col pro"><h3>正面 · ' + pros.length + '</h3>' + (pros.map(pt).join('') || '<div class="empty">没有找到正面要点</div>') + '</div>' +
      '<div class="col con"><h3>需要留意 · ' + cons.length + '</h3>' + (cons.map(pt).join('') || '<div class="empty">没有找到需要留意的要点</div>') + '</div></div></section>';
    var paras = (r.brief.paragraphs || []).map(briefBlock).join('');
    html += '<section class="sec brief" id="sec-brief"><div class="sec-h"><h2>调研简报</h2><small>每句都标了出处</small></div>' +
      '<div class="by">' + (r.brief.by === 'zhida' ? '由知乎直答根据下列来源生成' : '由下列来源按固定模板整理，未添加来源以外的信息') + '</div>' + paras +
      '<ol class="srcs">' + S.map(function (s, i) {
        return '<li id="src-' + (i + 1) + '"><span class="i">[' + (i + 1) + ']</span><span><span class="kind">' + esc(s.kind) + '</span><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.desc) + '</a> · ' + esc(s.author) + '</span></li>';
      }).join('') + '</ol></section>';
    html += '<section class="sec" id="sec-qs"><div class="sec-h"><h2>面试题清单</h2><small>' + r.questions.length + ' 题 · 每题可点回原帖</small></div>' +
      thinBox(r.thin, 'questions') +
      (r.questions.length ? '<ol class="qs">' + r.questions.map(function (q) {
        var s = S[idx[q.src] - 1];
        return '<li><span class="round">' + esc(q.round) + '</span>' + esc(q.q) + (s ? '<span class="src">出自 <a href="' + esc(s.url) + '" target="_blank" rel="noopener">[' + idx[q.src] + '] ' + esc(s.author) + '</a></span>' : '') + '</li>';
      }).join('') + '</ol>' : '<div class="empty">没有找到可溯源的面试题</div>') + '</section>';
    var other = (r.thin || []).filter(function (x) { return x.section !== 'points' && x.section !== 'questions'; });
    if (other.length) html += '<section class="sec" id="sec-thin">' + thinBox(other) + '</section>';
    html += '</div>';
    $('#out').innerHTML = html;
    var how = $('#how'); if (how) how.hidden = true;
      var ban = $('#demoBanner'); if (ban) ban.hidden = true;
  }

  $('#form').addEventListener('submit', function (e) {
    e.preventDefault();
    document.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('on'); });
    var p = tab === 'jd' ? { jd: $('#jd').value.trim() } : { company: $('#company').value.trim(), role: $('#role').value.trim() };
    if (!p.jd && !p.company) { setStatus('请先填写公司（或粘贴一段 JD）。', true); return; }
    history.replaceState(null, '', '/');
    run(p);
  });

  fetch('/api/research?status=1').then(function (r) { return r.json(); }).then(function (s) {
    siteMode = s.mode;
    var tag = $('#modeTag');
    tag.textContent = s.mode === 'live' ? '实时' : '示例';
    tag.className = 'mode-tag ' + s.mode;
    tag.title = s.mode === 'live' ? '实时检索知乎开放平台，结果缓存 12 小时' : '当前为示例数据模式';
    $('#demoBanner').hidden = s.mode !== 'demo';
    $('#presetBtns').innerHTML = s.presets.map(function (p) { return '<button type="button" class="chip" data-id="' + esc(p.id) + '" data-c="' + esc(p.company) + '" data-r="' + esc(p.role) + '">' + esc(p.label) + '</button>'; }).join('');
    document.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        document.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); });
        $('#company').value = c.dataset.c; $('#role').value = c.dataset.r;
        history.replaceState(null, '', '/?preset=' + c.dataset.id);
        run({ preset: c.dataset.id });
      });
    });
    var pre = new URLSearchParams(location.search).get('preset');
    if (pre) { var c = document.querySelector('.chip[data-id="' + pre + '"]'); if (c) c.click(); }
  }).catch(function () { $('#modeTag').textContent = '离线'; });
})();
