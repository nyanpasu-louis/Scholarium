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
const urlInput = document.getElementById('urls');
const btnRun = document.getElementById('btn-run');
const btnDownload = document.getElementById('btn-download');
const statBar = document.getElementById('stat-bar');
const resultsTable = document.getElementById('results-table-wrapper');
const rightEmpty = document.getElementById('right-empty');
const resultsTbody = document.getElementById('results-tbody');
const resultsSummary = document.getElementById('results-summary');
const copyFeedback = document.getElementById('copy-feedback');
const copyButtons = document.querySelectorAll('.th-copy-btn');
const copyTimers = new WeakMap();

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
  const atBottom = logArea.scrollHeight - logArea.scrollTop - logArea.clientHeight < 12;
  logPlaceholder.hidden = true;
  const span = document.createElement('div');
  span.textContent = text;
  span.className = 'log-line' + (cls ? ' ' + cls : '');
  logArea.appendChild(span);
  if (atBottom) logArea.scrollTop = logArea.scrollHeight;
}

function clearLog() {
  logArea.querySelectorAll('.log-line').forEach(el => el.remove());
  logPlaceholder.hidden = false;
}

urlInput.addEventListener('input', () => urlInput.setCustomValidity(''));

async function startCrawl() {
  const urls = urlInput.value.trim();
  if (!urls) {
    urlInput.setCustomValidity('请输入至少一个 URL');
    urlInput.focus();
    urlInput.reportValidity();
    return;
  }

  btnRun.disabled = true;
  btnDownload.disabled = true;
  resultsTable.hidden = true;
  resultsSummary.textContent = '';
  rightEmpty.hidden = false;
  rightEmpty.textContent = '正在采集…';
  statBar.hidden = true;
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
      showRunError(err.error || '启动失败');
      return;
    }
  } catch(e) {
    showRunError('连接失败：' + e.message);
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
      fetchResults();
    }
  };

  eventSource.onerror = function() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    showRunError('运行日志连接中断');
  };
}

function showRunError(message) {
  appendLog(message, 'status-err');
  setStatus('error', '已停止');
  rightEmpty.textContent = '采集中断，请查看运行日志';
  btnRun.disabled = false;
}

async function fetchResults() {
  try {
    const resp = await fetch('/results');
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    const results = data.results || [];
    _allResults = results;

    const hasC = results.filter(r => r.status === '').length;
    const noC  = results.filter(r => r.status === '主页无内容').length;
    const dead = results.filter(r => r.status === '链接无效').length;

    statBar.innerHTML =
      '<span>总计 <strong>' + results.length + '</strong></span>' +
      '<span class="status-ok">有内容 <strong>' + hasC + '</strong></span>' +
      '<span class="status-warn">无内容 <strong>' + noC + '</strong></span>' +
      '<span class="status-err">无效 <strong>' + dead + '</strong></span>';
    statBar.hidden = false;

    resultsSummary.textContent = '共 ' + results.length + ' 条';

    var html = '';
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      var statusText = r.status || '有内容';
      var statusCls = r.status === '链接无效' ? 'status-err' :
                      r.status === '主页无内容' ? 'status-warn' :
                      'status-ok';

      html += '<tr>' +
        '<td class="col-content"><div class="cell-content">' + escHtml(r.content || '') + '</div></td>' +
        '<td class="col-email"><div class="cell-email">' + escHtml(r.email || '') + '</div></td>' +
        '<td class="col-status"><div class="cell-status ' + statusCls + '">' + escHtml(statusText) + '</div></td>' +
        '</tr>';
    }
    resultsTbody.innerHTML = html;

    rightEmpty.textContent = '本次采集无结果';
    rightEmpty.hidden = results.length > 0;
    resultsTable.hidden = results.length === 0;
    btnDownload.disabled = results.length === 0 || !data.output_file;
    setStatus('done', '完成');
  } catch(e) {
    appendLog('读取采集结果失败：' + e.message, 'status-err');
    setStatus('error', '读取失败');
    rightEmpty.textContent = '无法显示采集结果，请查看运行日志';
  } finally {
    btnRun.disabled = false;
  }
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function copyColumn(colIdx) {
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
  const button = copyButtons[colIdx];
  let message;
  try {
    await navigator.clipboard.writeText(values.join('\n'));
    message = '已复制';
  } catch {
    message = '复制失败';
  }
  copyFeedback.textContent = button.getAttribute('aria-label') + '：' + message;
  button.textContent = message;
  button.dataset.feedback = '';
  clearTimeout(copyTimers.get(button));
  copyTimers.set(button, setTimeout(() => {
    button.textContent = '复制';
    delete button.dataset.feedback;
  }, 1500));
}

function downloadExcel() {
  window.location.href = '/download';
}
