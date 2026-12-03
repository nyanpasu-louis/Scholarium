// ============================================================================
// 主题 —— 浅色 / 深色 / 跟随浏览器，默认浅色，选择持久化
// ============================================================================
(function(){
  var KEY = "scholarium-theme";
  var root = document.documentElement;
  var options = document.querySelectorAll(".theme-option");
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var mode = "light";

  function resolve(m){
    if (m === "auto") return media && media.matches ? "dark" : "light";
    return m;
  }

  function apply(m){
    mode = m;
    root.setAttribute("data-theme", resolve(m));
    options.forEach(function(btn){
      btn.setAttribute("aria-pressed", btn.getAttribute("data-theme-value") === m ? "true" : "false");
    });
  }

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved !== "light" && saved !== "dark" && saved !== "auto") saved = "light";
  apply(saved);

  options.forEach(function(btn){
    btn.addEventListener("click", function(){
      var m = btn.getAttribute("data-theme-value");
      apply(m);
      try { localStorage.setItem(KEY, m); } catch (e) {}
    });
  });

  if (media) {
    var onChange = function(){ if (mode === "auto") apply("auto"); };
    if (media.addEventListener) media.addEventListener("change", onChange);
    else if (media.addListener) media.addListener(onChange);
  }
})();

// ============================================================================
// Scholarium Web UI — 主交互脚本
// ============================================================================

const logArea = document.getElementById('log-area');
const logPlaceholder = document.getElementById('log-placeholder');
const btnRun = document.getElementById('btn-run');
const btnDownload = document.getElementById('btn-download');
const statBar = document.getElementById('stat-bar');
const resultsPanel = document.getElementById('results-panel');
const rightEmpty = document.getElementById('right-empty');
const resultsTbody = document.getElementById('results-tbody');
const resultsSummary = document.getElementById('results-summary');

let eventSource = null;
var _allResults = [];

function setStatus(state, text) {
  var el = document.getElementById('run-status');
  if (!el) return;
  el.setAttribute('data-state', state);
  var label = el.querySelector('.status-text');
  if (label) label.textContent = text;
}

function appendLog(text, cls) {
  if (logPlaceholder) logPlaceholder.style.display = 'none';
  const span = document.createElement('div');
  span.textContent = text;
  span.className = 'log-line' + (cls ? ' ' + cls : '');
  logArea.appendChild(span);
  logArea.scrollTop = logArea.scrollHeight;
}

function clearLog() {
  logArea.querySelectorAll('.log-line').forEach(el => el.remove());
  if (logPlaceholder) logPlaceholder.style.display = '';
}

async function startCrawl() {
  const urls = document.getElementById('urls').value.trim();
  if (!urls) { alert('请输入至少一个 URL'); return; }

  btnRun.disabled = true;
  btnDownload.disabled = true;
  resultsPanel.style.display = 'none';
  rightEmpty.style.display = '';
  statBar.style.display = 'none';
  clearLog();
  setStatus('running', '运行中');
  appendLog('正在启动采集任务…', 'status-warn');

  const config = {
    urls: urls,
    timeout: parseInt(document.getElementById('timeout').value) || 5,
    retries: parseInt(document.getElementById('retries').value) || 3,
    delay_min: parseFloat(document.getElementById('delay_min').value) || 0.1,
    delay_max: parseFloat(document.getElementById('delay_max').value) || 0.5,
    min_content_len: parseInt(document.getElementById('min_content_len').value) || 30,
    output_filename: document.getElementById('output_filename').value || 'teachers.xlsx'
  };

  try {
    const resp = await fetch('/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });
    if (!resp.ok) {
      const err = await resp.json();
      appendLog('错误: ' + (err.error || '启动失败'), 'status-err');
      setStatus('error', '已停止');
      btnRun.disabled = false;
      return;
    }
  } catch(e) {
    appendLog('连接失败: ' + e.message, 'status-err');
    setStatus('error', '已停止');
    btnRun.disabled = false;
    return;
  }

  if (eventSource) eventSource.close();
  eventSource = new EventSource('/stream');

  eventSource.onmessage = function(e) {
    const data = JSON.parse(e.data);
    if (data.type === 'log') {
      appendLog(data.text);
    } else if (data.type === 'done') {
      eventSource.close();
      eventSource = null;
      btnRun.disabled = false;
      setStatus('done', '完成');
      fetchResults();
    }
  };

  eventSource.onerror = function() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    btnRun.disabled = false;
    setStatus('error', '已停止');
  };
}

async function fetchResults() {
  try {
    const resp = await fetch('/results');
    const data = await resp.json();
    const results = data.results || [];
    if (results.length === 0) return;

    _allResults = results;

    const hasC = results.filter(r => r.status === '').length;
    const noC  = results.filter(r => r.status === '主页无内容').length;
    const dead = results.filter(r => r.status === '链接无效').length;

    statBar.innerHTML =
      '<span>总计: <strong>' + results.length + '</strong></span>' +
      '<span style="color:var(--success)">有内容: <strong>' + hasC + '</strong></span>' +
      '<span style="color:var(--warn)">无内容: <strong>' + noC + '</strong></span>' +
      '<span style="color:var(--error)">无效: <strong>' + dead + '</strong></span>';
    statBar.style.display = 'flex';

    resultsSummary.textContent = '共 ' + results.length + ' 条';

    var html = '';
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      var statusText = r.status || '';
      var statusCls = r.status === '链接无效' ? 'status-error' :
                      r.status === '主页无内容' ? 'status-no-content' :
                      'status-ok';

      html += '<tr>' +
        '<td class="col-content"><div class="cell-content">' + escHtml(r.content || '') + '</div></td>' +
        '<td class="col-email"><div class="cell-email">' + escHtml(r.email || '') + '</div></td>' +
        '<td class="col-status"><div class="cell-status ' + statusCls + '">' + escHtml(statusText) + '</div></td>' +
        '</tr>';
    }
    resultsTbody.innerHTML = html;

    rightEmpty.style.display = 'none';
    resultsPanel.style.display = 'flex';

    if (data.output_file) {
      btnDownload.disabled = false;
      document.getElementById('btn-download-bottom').disabled = false;
    }
  } catch(e) {
    console.error(e);
  }
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function toggleAdvanced() {
  var btn = document.getElementById('advanced-toggle');
  var panel = document.getElementById('advanced-params');
  var open = btn.classList.toggle('open');
  panel.classList.toggle('open', open);
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function copyColumn(colIdx) {
  var values = [];
  for (var i = 0; i < _allResults.length; i++) {
    var r = _allResults[i];
    var val = colIdx === 0 ? (r.content || '') :
              colIdx === 1 ? (r.email || '') :
              (r.status || '');
    if (val.indexOf('\n') !== -1 || val.indexOf('"') !== -1 || val.indexOf(',') !== -1) {
      val = '"' + val.replace(/"/g, '""') + '"';
    }
    values.push(val);
  }
  var text = values.join('\n');
  navigator.clipboard.writeText(text).then(function() {
    var btns = document.querySelectorAll('.th-copy-btn');
    var btn = btns[colIdx];
    if (btn) {
      var orig = btn.textContent;
      btn.textContent = '已复制';
      btn.classList.add('copied');
      setTimeout(function() {
        btn.textContent = orig;
        btn.classList.remove('copied');
      }, 1500);
    }
  }).catch(function(err) {
    console.error('复制失败:', err);
  });
}

function downloadExcel() {
  window.location.href = '/download';
}
