const templateModal = document.getElementById('templateModal')
  ? new bootstrap.Modal(document.getElementById('templateModal'))
  : null;

const loadTemplates = async () => {
  const tbody = document.getElementById('templatesTableBody');
  const response = await Api.get('/api/templates');
  const templates = Utils.asArray(response.data);

  tbody.innerHTML = templates.length
    ? templates
        .map(
          (t) => `
      <tr>
        <td>${Utils.escapeHtml(t.title)}</td>
        <td>${Utils.escapeHtml(t.category || '—')}</td>
        <td class="text-truncate" style="max-width:300px">${Utils.escapeHtml(t.body)}</td>
        <td>${t.isActive ? 'Yes' : 'No'}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary" data-edit="${t.id}">Edit</button>
          <button class="btn btn-sm btn-outline-danger" data-delete="${t.id}">Delete</button>
        </td>
      </tr>
    `,
        )
        .join('')
    : '<tr><td colspan="5" class="text-center text-muted py-4">No templates</td></tr>';

  tbody.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openEdit(Number(btn.dataset.edit), templates));
  });

  tbody.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete template?')) return;
      await Api.delete(`/api/templates/${btn.dataset.delete}`);
      await loadTemplates();
    });
  });
};

const openEdit = (id, templates) => {
  const t = templates.find((x) => x.id === id);
  if (!t) return;
  document.getElementById('templateModalTitle').textContent = 'Edit Template';
  document.getElementById('templateId').value = t.id;
  document.getElementById('templateTitle').value = t.title;
  document.getElementById('templateCategory').value = t.category || '';
  document.getElementById('templateBody').value = t.body;
  document.getElementById('templateActive').checked = t.isActive;
  templateModal?.show();
};

document.getElementById('createTemplateBtn')?.addEventListener('click', () => {
  document.getElementById('templateForm').reset();
  document.getElementById('templateId').value = '';
  document.getElementById('templateModalTitle').textContent = 'New Template';
  document.getElementById('templateActive').checked = true;
  templateModal?.show();
});

document.getElementById('templateForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('templateId').value;
  const payload = {
    title: document.getElementById('templateTitle').value.trim(),
    category: document.getElementById('templateCategory').value.trim() || null,
    body: document.getElementById('templateBody').value.trim(),
    isActive: document.getElementById('templateActive').checked,
  };

  if (id) {
    await Api.patch(`/api/templates/${id}`, payload);
  } else {
    await Api.post('/api/templates', payload);
  }

  templateModal?.hide();
  await loadTemplates();
  Utils.showAlert('pageAlert', 'Template saved.', 'success');
});

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    await Utils.loadCurrentUser();
    await loadTemplates();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
