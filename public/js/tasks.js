let taskPage = 1;
let currentUserId = null;
const taskModal = document.getElementById('taskModal')
  ? new bootstrap.Modal(document.getElementById('taskModal'))
  : null;

const loadTasks = async () => {
  const tbody = document.getElementById('tasksTableBody');
  tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Loading...</td></tr>';

  const params = new URLSearchParams({ page: taskPage, limit: 20 });
  const status = document.getElementById('taskStatusFilter')?.value;
  if (status) params.set('status', status);
  if (document.getElementById('taskOverdueOnly')?.checked) params.set('overdue', 'true');
  if (document.getElementById('taskMineOnly')?.checked && currentUserId) {
    params.set('assignedTo', currentUserId);
  }

  const response = await Api.get(`/api/tasks?${params}`);
  const tasks = Utils.asArray(response.data);

  tbody.innerHTML = tasks.length
    ? tasks
        .map(
          (task) => `
      <tr>
        <td>${Utils.escapeHtml(task.title)}</td>
        <td><a href="/leads/${task.lead.id}">${Utils.leadName(task.lead)}</a></td>
        <td>${Utils.escapeHtml(task.assignedTo?.name || '—')}</td>
        <td><span class="badge text-bg-light border">${task.priority}</span></td>
        <td>${Utils.formatDate(task.dueAt)}</td>
        <td>${Utils.escapeHtml(task.status)}</td>
        <td class="text-end">
          ${task.status === 'PENDING' ? `<button class="btn btn-sm btn-outline-success" data-complete="${task.id}">Done</button>` : ''}
        </td>
      </tr>
    `,
        )
        .join('')
    : '<tr><td colspan="7" class="text-center text-muted py-4">No tasks</td></tr>';

  tbody.querySelectorAll('[data-complete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await Api.patch(`/api/tasks/${btn.dataset.complete}`, { status: 'COMPLETED' });
      await loadTasks();
    });
  });

  Utils.renderPagination('tasksPagination', response.meta, (page) => {
    taskPage = page;
    loadTasks().catch((error) => Utils.showAlert('pageAlert', error.message));
  });
};

document.getElementById('createTaskBtn')?.addEventListener('click', () => {
  document.getElementById('taskForm').reset();
  taskModal?.show();
});

document.getElementById('taskForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dueVal = document.getElementById('taskDueAt').value;
  await Api.post('/api/tasks', {
    leadId: Number(document.getElementById('taskLeadId').value),
    title: document.getElementById('taskTitle').value.trim(),
    priority: document.getElementById('taskPriority').value,
    dueAt: dueVal ? new Date(dueVal).toISOString() : null,
  });
  taskModal?.hide();
  taskPage = 1;
  await loadTasks();
  Utils.showAlert('pageAlert', 'Task created.', 'success');
});

['taskStatusFilter', 'taskOverdueOnly', 'taskMineOnly'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', () => {
    taskPage = 1;
    loadTasks().catch((error) => Utils.showAlert('pageAlert', error.message));
  });
});

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    const me = await Api.get('/api/auth/me');
    currentUserId = me.data.user.id;
    await loadTasks();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
