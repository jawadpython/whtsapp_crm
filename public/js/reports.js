const loadReports = async () => {
  const response = await Api.get('/api/reports/summary');
  const data = response.data || {};

  document.getElementById('rptTotal').textContent = data.totalLeads ?? 0;
  document.getElementById('rptNew').textContent = data.newLeads30d ?? 0;
  document.getElementById('rptConversion').textContent = `${data.conversionRate ?? 0}%`;
  document.getElementById('rptResponse').textContent =
    data.avgFirstResponseMinutes != null ? `${data.avgFirstResponseMinutes}m` : '—';

  const pipeline = document.getElementById('rptPipeline');
  const stages = Utils.asArray(data.stages);
  const byStatus = data.byStatus || {};
  const total = data.totalLeads || 1;

  pipeline.innerHTML = (stages.length ? stages.map((stage) => [stage.key, byStatus[stage.key] ?? 0]) : Object.entries(byStatus))
    .map(([status, count]) => {
      const pct = Math.round((count / total) * 100);
      const color = stages.find((stage) => stage.key === status)?.color ?? '#64748b';
      return `
        <div class="pipeline-item">
          <span>${Utils.statusBadge(status)}</span>
          <div class="pipeline-bar"><span style="width:${pct}%;background:${Utils.escapeHtml(color)}"></span></div>
          <strong>${count}</strong>
        </div>
      `;
    })
    .join('');

  const agents = Utils.asArray(data.agentStats);
  document.getElementById('rptAgents').innerHTML = agents.length
    ? agents
        .map(
          (a) => `
        <tr>
          <td>${Utils.escapeHtml(a.user.name)}</td>
          <td>${a.assignedLeads}</td>
          <td>${a.messagesSent}</td>
        </tr>
      `,
        )
        .join('')
    : '<tr><td colspan="3" class="text-center text-muted py-4">No data</td></tr>';
};

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    await Utils.loadCurrentUser();
    await loadReports();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
