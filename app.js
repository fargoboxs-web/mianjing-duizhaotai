(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var busy = false, tab = 'cr', lastKey = '';
  var memo = {};

  // tabs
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

  function run(params) {
    var key = JSON.stringify(params);
    if (busy || key === lastKey && $('#out').innerHTML) return; // 防抖：进行中或同一查询不重复请求
    busy = true; lastKey = key;
    $('#go').disabled = true;
    setStatus('<span class="spin"></span>正在检索知乎面经和公司评价…');
    $('#out').innerHTML = '';
    api(params).then(function (j) {
      if (!j.ok && !j.report) { setStatus(esc(j.error || '出错了，请稍后再试'), true); if (j.parsed) $('#out').innerHTML = parsedCard(j.parsed); return; }
      setStatus(j.error ? esc(j.error) : '');
      if (!j.report) { $('#out').innerHTML = parsedCard(j.parsed) + noPreset(j.notice); return; }
      render(j);
      var t = $('#out').getBoundingClientRect().top + window.scrollY - 70;
      window.scrollTo({ top: t, behavior: 'smooth' });
    }).catch(function () { setStatus('网络异常，请稍后重试。', true); lastKey = ''; })
      .then(function () { busy = false; $('#go').disabled = false; });
  }

  function parsedCard(p) {
    var kwLabel = p.keywordsFrom === 'jd' ? '从 JD 中识别' : '按岗位类别推荐';
    return '<section class="card" id="sec-parsed"><div class="sec-h"><span class="n">1</span><h2>解析结果</h2></div><div class="parsed">' +
      '<div class="kv"><span>公司</span><b>' + esc(p.company || '未识别') + '</b></div>' +
      '<div class="kv"><span>岗位</span><b>' + esc((p.role || '未识别') + (p.internship ? '（实习）' : '')) + '</b></div>' +
      '<div class="kv" style="flex:1"><span>关键词 · ' + kwLabel + '</span><div class="kws">' + (p.keywords || []).map(function (k) { return '<span class="kw">' + esc(k) + '</span>'; }).join('') + '</div></div>' +
      '</div></section>';
  }

  function noPreset(msg) {
    return '<section class="card"><div class="thin"><b>来源不足，暂不生成报告</b>' + esc(msg) + '</div><div class="empty">可以先点上方的示例，看看完整报告长什么样。</div></section>';
  }

  function thinBox(thin, section) {
    var t = (thin || []).filter(function (x) { return !section || x.section === section; });
    if (!t.length) return '';
    return '<div class="thin"><b>⚠ 来源不足提示</b>' + (t.length === 1 ? esc(t[0].text) : '<ul>' + t.map(function (x) { return '<li>' + esc(x.text) + '</li>'; }).join('') + '</ul>') + '</div>';
  }

  function render(j) {
    var r = j.report, S = r.sources;
    var idx = {}; S.forEach(function (s, i) { idx[s.id] = i + 1; });
    var srcLine = function (id) {
      var s = S[idx[id] - 1]; if (!s) return '';
      return '<span class="src">来源 [' + idx[id] + '] <a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.desc) + '</a> · ' + esc(s.author) + '</span>';
    };
    var pt = function (p) { return '<div class="pt"><span class="tag ' + (p.type === '事实' ? 'fact' : 'op') + '">' + esc(p.type) + '</span>' + esc(p.text) + srcLine(p.src) + '</div>'; };
    var pros = r.points.filter(function (p) { return p.side === 'pro'; });
    var cons = r.points.filter(function (p) { return p.side === 'con'; });
    var html = '';
    html += parsedCard(r.parsed);
    // 2. 对照表
    html += '<section class="card" id="sec-cmp"><div class="sec-h"><span class="n">2</span><h2>正反对照表</h2><small>' + r.points.length + ' 条要点 · ' + S.length + ' 个来源</small></div>' +
      '<p class="legend"><span class="tag fact">事实</span>作者陈述的可核对经过（流程、题目、时间）　<span class="tag op">观点</span>个人感受与判断</p>' +
      thinBox(r.thin, 'points') +
      '<div class="cmp"><div class="col pro"><h3>👍 正面 · ' + pros.length + '</h3>' + (pros.map(pt).join('') || '<div class="empty">没有找到正面要点</div>') + '</div>' +
      '<div class="col con"><h3>⚠ 需要留意 · ' + cons.length + '</h3>' + (cons.map(pt).join('') || '<div class="empty">没有找到负面要点</div>') + '</div></div></section>';
    // 3. 简报
    var paras = r.brief.paragraphs.map(function (p) {
      return '<p>' + esc(p).replace(/\[(\d+)\]/g, function (m, n) { return '<sup><a href="#src-' + n + '">[' + n + ']</a></sup>'; }) + '</p>';
    }).join('');
    html += '<section class="card brief" id="sec-brief"><div class="sec-h"><span class="n">3</span><h2>调研简报</h2><small>每句都标了出处</small></div>' +
      '<div class="by">' + (r.brief.by === 'zhida' ? '由知乎直答根据下列来源生成' : '由下列来源按固定模板整理，未添加来源以外的信息') + '</div>' + paras +
      '<ol class="srcs">' + S.map(function (s, i) {
        return '<li id="src-' + (i + 1) + '"><span class="i">[' + (i + 1) + ']</span><span><span class="kind">' + esc(s.kind) + '</span><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.desc) + '</a> · ' + esc(s.author) + '</span></li>';
      }).join('') + '</ol></section>';
    // 4. 题单
    html += '<section class="card" id="sec-qs"><div class="sec-h"><span class="n">4</span><h2>面试题清单</h2><small>' + r.questions.length + ' 题 · 每题可点回原帖</small></div>' +
      thinBox(r.thin, 'questions') +
      (r.questions.length ? '<ol class="qs">' + r.questions.map(function (q) {
        var s = S[idx[q.src] - 1];
        return '<li><span class="round">' + esc(q.round) + '</span>' + esc(q.q) + '<span class="src">出自 <a href="' + esc(s.url) + '" target="_blank" rel="noopener">[' + idx[q.src] + '] ' + esc(s.author) + '</a></span></li>';
      }).join('') + '</ol>' : '<div class="empty">没有找到可溯源的面试题</div>') + '</section>';
    // 5. 其他来源提示
    var other = (r.thin || []).filter(function (x) { return x.section !== 'points' && x.section !== 'questions'; });
    if (other.length) html += '<section class="card" id="sec-thin"><div class="sec-h"><span class="n">5</span><h2>来源充足度</h2></div>' + thinBox(other) + '</section>';
    else html += '<section class="card" id="sec-thin"><div class="sec-h"><span class="n">5</span><h2>来源充足度</h2></div><p style="margin:0;color:var(--sub);font-size:14px">' + S.length + ' 个来源、' + r.points.length + ' 条要点、' + r.questions.length + ' 道题，达到最低展示标准（≥3 个来源、≥4 条要点、≥4 道题）。' + ((r.thin || []).length ? '个别板块的不足已在对应位置标出。' : '') + '</p></section>';
    $('#out').innerHTML = html;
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
    var tag = $('#modeTag');
    tag.textContent = s.mode === 'live' ? '实时 · 知乎开放平台' : '示例数据模式';
    tag.className = 'mode-tag ' + s.mode;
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
