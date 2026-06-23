let currentPage = 1;

const loadActivities = async () => {
  const tbody = document.getElementById('activitiesTableBody');
  tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Loading...</td></tr>';

  const response = await Api.get(`/api/dashboard/activity?page=${currentPage}&limit=20`);
  const activities = Utils.asArray(response.data);

  tbody.innerHTML = activities.length
    ? activities
        .map(
          (item) => `
      <tr>
        <td><span class="badge text-bg-light border">${Utils.escapeHtml(item.type)}</span></td>
        <td>${Utils.escapeHtml(item.description)}</td>
        <td>${item.lead ? `<a href="/leads/${item.lead.id}">${Utils.leadName(item.lead)}</a>` : '—'}</td>
        <td>${Utils.escapeHtml(item.user?.name || 'System')}</td>
        <td>${Utils.formatDate(item.createdAt)}</td>
      </tr>
    `,
        )
        .join('')
    : '<tr><td colspan="5" class="text-center text-muted py-4">No activities found</td></tr>';

  Utils.renderPagination('activitiesPagination', response.meta, (page) => {
    currentPage = page;
    loadActivities().catch((error) => Utils.showAlert('pageAlert', error.message));
  });
};

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    await Utils.loadCurrentUser();
    await loadActivities();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
