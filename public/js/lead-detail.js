let messagePage = 1;
let leadId = null;
let users = [];

const renderMessageContent = (message) => Utils.renderWhatsAppMessageContent(message);

const renderLeadInfo = (lead) => {
  document.getElementById('leadInfoPanel').innerHTML = `
    <div class="mb-3"><strong>${Utils.escapeHtml(lead.name || 'Unnamed Lead')}</strong></div>
    <dl class="row mb-0">
      <dt class="col-sm-4">Phone</dt><dd class="col-sm-8">${Utils.escapeHtml(lead.phone)}</dd>
      <dt class="col-sm-4">Email</dt><dd class="col-sm-8">${Utils.escapeHtml(lead.email || '—')}</dd>
      <dt class="col-sm-4">Company</dt><dd class="col-sm-8">${Utils.escapeHtml(lead.company || '—')}</dd>
      <dt class="col-sm-4">Status</dt><dd class="col-sm-8">${Utils.statusBadge(lead.status)}</dd>
      <dt class="col-sm-4">Assignee</dt><dd class="col-sm-8">${Utils.escapeHtml(lead.assignedTo?.name || '—')}</dd>
      <dt class="col-sm-4">Source</dt><dd class="col-sm-8 text-capitalize">${Utils.escapeHtml(lead.source)}</dd>
      <dt class="col-sm-4">Messages</dt><dd class="col-sm-8">${lead._count?.messages ?? 0}</dd>
      <dt class="col-sm-4">Created</dt><dd class="col-sm-8">${Utils.formatDate(lead.createdAt)}</dd>
      <dt class="col-sm-4">Last Message</dt><dd class="col-sm-8">${Utils.formatDate(lead.lastMessageAt)}</dd>
    </dl>
  `;

  document.getElementById('editName').value = lead.name || '';
  document.getElementById('editEmail').value = lead.email || '';
  document.getElementById('editStatus').value = lead.status;

  const assigneeEl = document.getElementById('editAssignee');
  if (assigneeEl) {
    assigneeEl.innerHTML =
      '<option value="">Unassigned</option>' +
      users.map(
        (u) => `<option value="${u.id}" ${lead.assignedToId === u.id ? 'selected' : ''}>${Utils.escapeHtml(u.name)}</option>`,
      ).join('');
  }
};

const loadNotes = async () => {
  const response = await Api.get(`/api/leads/${leadId}/notes`);
  const notes = Utils.asArray(response.data);
  document.getElementById('notesPanel').innerHTML = notes.length
    ? notes
        .map(
          (n) => `
      <div class="border rounded p-2 mb-2 small">
        <div>${Utils.escapeHtml(n.content)}</div>
        <div class="text-muted">${Utils.escapeHtml(n.user?.name || 'User')} · ${Utils.formatRelative(n.createdAt)}</div>
      </div>
    `,
        )
        .join('')
    : '<div class="text-muted small">No notes yet</div>';
};

const loadMessages = async () => {
  const panel = document.getElementById('messagesPanel');
  panel.innerHTML = '<div class="text-center text-muted py-4">Loading messages...</div>';

  const response = await Api.get(`/api/leads/${leadId}/messages?page=${messagePage}&limit=15`);
  const messages = Utils.asArray(response.data);

  panel.innerHTML = messages.length
    ? messages
        .map((message) => {
          const directionClass = message.direction === 'OUTBOUND' ? 'outbound' : 'inbound';
          return `
      <div class="message-bubble ${directionClass}">
        ${renderMessageContent(message)}
        <div class="message-meta">${Utils.escapeHtml(message.direction)} · ${Utils.formatDate(message.messageTimestamp)}</div>
      </div>
    `;
        })
        .join('')
    : '<div class="text-center text-muted py-4">No messages yet</div>';

  panel.scrollTop = panel.scrollHeight;

  Utils.renderPagination('messagesPagination', response.meta, (page) => {
    messagePage = page;
    loadMessages().catch((error) => Utils.showAlert('pageAlert', error.message));
  });

  await Api.post(`/api/leads/${leadId}/read`, {});
};

const loadLead = async () => {
  const response = await Api.get(`/api/leads/${leadId}`);

  if (!response.data) {
    throw new Error('Lead not found');
  }

  renderLeadInfo(response.data);
};

document.getElementById('leadUpdateForm')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const status = document.getElementById('editStatus').value;
  const assigneeVal = document.getElementById('editAssignee')?.value;
  const payload = {
    name: document.getElementById('editName').value.trim() || null,
    email: document.getElementById('editEmail').value.trim() || null,
    company: document.getElementById('editCompany').value.trim() || null,
    assignedToId: assigneeVal ? Number(assigneeVal) : null,
  };

  try {
    await Api.patch(`/api/leads/${leadId}`, payload);
    await Api.patch(`/api/leads/${leadId}/status`, { status });
    await loadLead();
    Utils.showAlert('pageAlert', 'Lead updated successfully.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('sendMessageBtn')?.addEventListener('click', async () => {
  const body = document.getElementById('composeInput')?.value.trim();
  if (!body) return;

  try {
    await Api.post(`/api/leads/${leadId}/messages`, { body });
    document.getElementById('composeInput').value = '';
    messagePage = 1;
    await loadMessages();
    Utils.showAlert('pageAlert', 'Message sent.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('addNoteBtn')?.addEventListener('click', async () => {
  const content = document.getElementById('noteInput')?.value.trim();
  if (!content) return;

  try {
    await Api.post(`/api/leads/${leadId}/notes`, { content });
    document.getElementById('noteInput').value = '';
    await loadNotes();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('deleteLeadBtn')?.addEventListener('click', async () => {
  if (!window.confirm('Delete this lead?')) return;

  try {
    await Api.delete(`/api/leads/${leadId}`);
    window.location.href = '/leads';
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  leadId = Utils.getPageLeadId();

  if (!leadId) {
    Utils.showAlert('pageAlert', 'Invalid lead. Redirecting to leads list.');
    setTimeout(() => {
      window.location.href = '/leads';
    }, 1500);
    return;
  }

  Utils.bindSidebar();
  Utils.bindLogout();

  Sse.on('message.new', async (payload) => {
    if (payload.leadId === leadId) {
      await loadMessages();
    }
  });

  try {
    await Utils.loadCurrentUser();
    Utils.populateStatusSelect(document.getElementById('editStatus'));
    const usersRes = await Api.get('/api/users');
    users = Utils.asArray(usersRes.data);
    await loadLead();
    await loadMessages();
    await loadNotes();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);

    if (error.status === 404) {
      setTimeout(() => {
        window.location.href = '/leads';
      }, 2000);
    }
  }
});
