(() => {
  'use strict';
  const i18n = window.TriBodyI18n;
  const t = k => i18n.t(k);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let inspectedId = null;
  async function showDetail(id) {
    inspectedId = id;
    try {
      const d = await (await fetch(`/api/tasks/detail?task_id=${encodeURIComponent(id)}`, { cache: 'no-store' })).json();
      document.getElementById('widgetTaskHeading').textContent = `${d.task?.task_id || id} · ${d.task?.title || ''}`;
      document.getElementById('widgetTaskDetail').innerHTML = `<p>${esc(d.deliverable_summary || d.task?.current_step || '')}</p><ol class="step-list">${(d.steps || []).map(s => `<li><span class="step-chip">${esc(s.kind)}</span>${esc(s.summary)}</li>`).join('')}</ol><pre class="run-log-box">${esc(d.log_tail || '暂无日志输出')}</pre>`;
    } catch {}
  }
  const savedTheme = localStorage.getItem('tribody-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;

  function ringHtml(pct, color, pressure) {
    const has = typeof pct === 'number' && Number.isFinite(pct);
    const val = has ? Math.max(0, Math.min(100, pct)) : 0;
    return `<div class="ring-box" style="--card-accent:${esc(color)}"><svg viewBox="0 0 72 72"><circle class="ring-track" cx="36" cy="36" r="30"/><circle class="ring-arc" data-pressure="${esc(pressure)}" cx="36" cy="36" r="30" pathLength="100" style="stroke-dashoffset:${(100 - val).toFixed(1)};opacity:${has ? 1 : 0.15}"/></svg><span class="ring-center">${has ? Math.round(val) + '%' : '—'}</span></div>`;
  }

  async function poll() {
    try {
      const res = await fetch(`/api/state?lang=${encodeURIComponent(i18n.getLang())}`, { cache: 'no-store' });
      const data = await res.json();
      const lang = i18n.getLang();
      const roles = data.config?.roles || {};
      const pending = (data.decisions || []).filter(d => d.status === 'pending');
      const running = (data.tasks || []).filter(tk => tk.status === 'in_progress' || tk.status === 'review');

      document.getElementById('widgetStatus').textContent = pending.length
        ? t('popoverPending').replace('{n}', pending.length)
        : running.length
          ? t('popoverRunning').replace('{n}', running.length)
          : t('popoverReady');
      document.getElementById('widgetUpdated').textContent = data.server_time
        ? new Date(data.server_time).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
        : '';

      document.getElementById('widgetRings').innerHTML = (data.orbit?.nodes || []).map(n => {
        const burn = typeof n.burn_rate_pct_per_h === 'number' ? `−${n.burn_rate_pct_per_h.toFixed(1)}%/h` : '—';
        return `<div class="popover-ring-item">${ringHtml(n.remaining_pct, n.color, n.pressure)}<strong>${esc(n.name)}</strong><small>${esc(i18n.activityLabel(n) || burn)}</small>${i18n.quotaPool(n) ? `<small>${esc(i18n.quotaPool(n))}</small>` : ''}</div>`;
      }).join('');

      const decEl = document.getElementById('widgetDecision');
      if (pending.length) {
        decEl.hidden = false;
        decEl.innerHTML = `<p style="margin:0;font-size:12px;font-weight:600">${esc(pending[0].question)}</p>`;
      } else {
        decEl.hidden = true;
      }

      const recent = (data.tasks || []).filter(tk => tk.status === 'done').slice(0, 2);
      document.getElementById('widgetTasks').innerHTML = [...running.slice(0, 4), ...recent].length
        ? [...running.slice(0, 4), ...recent].map(tk => {
            const color = roles[tk.owner]?.color || '#22d3ee';
            const pct = Math.max(8, Math.min(100, Number(tk.progress) || 50));
            return `<button type="button" class="popover-task-row" data-widget-task="${esc(tk.task_id)}" style="--row-color:${esc(color)}"><i class="charge-bg" style="width:${pct}%"></i><span class="popover-task-title">${esc(tk.title)}<small class="task-live-step">${esc(tk.current_step || '')}</small></span><b class="popover-task-pct">${pct}%</b></button>`;
          }).join('')
        : `<p class="empty-note" style="margin:0">${t('popoverNoTasks')}</p>`;

      const r = data.routing || {};
      document.getElementById('widgetRoute').textContent = lang === 'zh' ? r.summary_zh : r.summary_en;
      document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
      if (inspectedId && document.getElementById('widgetTaskDialog').open) showDetail(inspectedId);
    } catch {
      document.getElementById('widgetRoute').textContent = t('statusOffline');
    }
  }

  document.getElementById('widgetRefresh').onclick = poll;
  document.getElementById('widgetTasks').onclick = e => { const b = e.target.closest('[data-widget-task]'); if (b) { document.getElementById('widgetTaskDialog').showModal(); showDetail(b.dataset.widgetTask); } };
  document.getElementById('widgetTaskClose').onclick = () => document.getElementById('widgetTaskDialog').close();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) poll();
  });
  poll();
  setInterval(() => {
    if (!document.hidden) poll();
  }, 5000);
})();
