const renderPipeline = (byStatus, totalLeads, stages = []) => {
  const container = document.getElementById('pipelineChart');
  if (!container) return;

  const stageMap = Object.fromEntries(stages.map((stage) => [stage.key, stage]));
  const entries = stages.length
    ? stages.map((stage) => [stage.key, byStatus?.[stage.key] ?? 0])
    : Object.entries(byStatus || {});

  container.innerHTML = entries
    .map(([status, count]) => {
      const percent = totalLeads ? Math.round((count / totalLeads) * 100) : 0;
      const color = stageMap[status]?.color ?? '#64748b';
      return `
        <div class="pipeline-item">
          <span>${Utils.statusBadge(status)}</span>
          <div class="pipeline-bar"><span style="width:${percent}%;background:${Utils.escapeHtml(color)}"></span></div>
          <strong>${count}</strong>
        </div>
      `;
    })
    .join('');
};

const loadDashboard = async () => {
  const [statsRes, messagesRes, activityRes] = await Promise.all([
    Api.get('/api/dashboard/stats'),
    Api.get('/api/dashboard/recent-messages?limit=8'),
    Api.get('/api/dashboard/activity?page=1&limit=8'),
  ]);

  const stats = statsRes.data || {};
  document.getElementById('statTotalLeads').textContent = stats.totalLeads ?? 0;
  document.getElementById('statNewLeads').textContent = stats.newLeads ?? 0;
  document.getElementById('statConversion').textContent = `${stats.conversionRate ?? 0}%`;
  document.getElementById('statUnread').textContent = stats.unreadMessages ?? 0;
  document.getElementById('statOverdue').textContent = stats.overdueTasks ?? 0;
  document.getElementById('statWonLost').textContent = `${stats.wonCount ?? 0} / ${stats.lostCount ?? 0}`;

  renderPipeline(stats.byStatus, stats.totalLeads, stats.stages);

  const messages = Utils.asArray(messagesRes.data);
  const messagesBody = document.getElementById('recentMessagesBody');
  messagesBody.innerHTML = messages.length
    ? messages
        .filter((message) => message.lead)
        .map(
          (message) => `
        <tr>
          <td><a href="/leads/${message.lead.id}">${Utils.leadName(message.lead)}</a></td>
          <td class="text-truncate" style="max-width:280px">${Utils.escapeHtml(Utils.messagePreviewText(message, ''))}</td>
          <td>${Utils.formatRelative(message.messageTimestamp)}</td>
        </tr>
      `,
        )
        .join('')
    : '<tr><td colspan="3" class="text-center text-muted py-4">No messages yet</td></tr>';

  const activities = Utils.asArray(activityRes.data);
  const activityBody = document.getElementById('recentActivityBody');
  activityBody.innerHTML = activities.length
    ? activities
        .map(
          (item) => `
        <tr>
          <td>${Utils.escapeHtml(item.description)}</td>
          <td>${item.lead?.id ? `<a href="/leads/${item.lead.id}">${Utils.leadName(item.lead)}</a>` : '—'}</td>
          <td>${Utils.escapeHtml(item.user?.name || 'System')}</td>
          <td>${Utils.formatRelative(item.createdAt)}</td>
        </tr>
      `,
        )
        .join('')
    : '<tr><td colspan="4" class="text-center text-muted py-4">No activity yet</td></tr>';
};

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    await Utils.loadCurrentUser();
    await loadDashboard();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
