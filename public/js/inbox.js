let inboxPage = 1;
let activeLeadId = null;
let activeLead = null;
let activeSessionId = undefined;
let activeReplySessionId = null;
let activeAccountTab = 'all';
let unreadBySession = { all: 0 };
let whatsappSessions = [];
let users = [];
let labels = [];
let templates = [];
let searchTimer = null;

const getStatusOptions = () =>
  (Utils.pipelineStagesList ?? []).map((stage) => ({
    value: stage.key,
    label: stage.name,
  }));

const sessionIdKey = (id) => (id === null || id === undefined ? 'none' : String(id));

const parseSessionId = (value) => {
  if (value === undefined || value === '' || value === 'none') {
    return null;
  }

  return Number(value);
};

const isActiveThread = (leadId, sessionId) =>
  activeLeadId === leadId && sessionIdKey(activeSessionId) === sessionIdKey(sessionId);

const accountLabel = (session) =>
  session?.displayName || session?.phoneNumber || session?.sessionKey || 'WhatsApp';

const tabShortLabel = (session) => {
  const name = (session?.displayName || session?.sessionKey || 'WA').trim();

  if (session?.phoneNumber) {
    return session.phoneNumber.slice(-4);
  }

  const words = name.split(/\s+/).filter(Boolean);

  if (words.length >= 2) {
    return `${words[0].slice(0, 3)} ${words[1].slice(0, 1)}`.trim();
  }

  return name.slice(0, 8);
};

const getInboxFilters = () => {
  const assignee = document.getElementById('inboxAssigneeFilter')?.value;
  const filters = {
    q: document.getElementById('inboxSearch')?.value.trim() || undefined,
    status: document.getElementById('inboxStatusFilter')?.value || undefined,
    unreadOnly: document.getElementById('inboxUnreadOnly')?.checked || undefined,
    page: inboxPage,
    limit: 30,
  };

  if (assignee === 'mine') filters.mine = true;
  else if (assignee === 'unassigned') filters.unassigned = true;
  else if (assignee) filters.assignedTo = Number(assignee);

  if (activeAccountTab !== 'all') {
    filters.whatsappSessionId = Number(activeAccountTab);
  }

  return filters;
};

const buildQuery = (filters) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '' && value !== false) {
      params.set(key, value === true ? 'true' : value);
    }
  });
  return params.toString();
};

const buildSessionQuery = (sessionId) => {
  if (sessionId === undefined) {
    return '';
  }

  const value = sessionId === null ? 'null' : sessionId;
  return `?whatsappSessionId=${value}`;
};

const renderConversationItem = (conv) => {
  const unread = conv.unreadCount > 0;
  const name = Utils.escapeHtml(Utils.displayLeadName(conv));
  const preview = Utils.escapeHtml(Utils.messagePreviewText(conv.lastMessage));
  const time = Utils.formatRelative(conv.lastMessageAt || conv.createdAt);
  const session = conv.whatsappSession || conv.lastMessage?.whatsappSession;
  const showAccount = activeAccountTab === 'all';
  const account = Utils.escapeHtml(accountLabel(session));
  const active = isActiveThread(conv.leadId, conv.whatsappSessionId) ? 'active' : '';
  const sessionAttr = sessionIdKey(conv.whatsappSessionId);

  return `
    <button type="button" class="inbox-conversation-item ${active}" data-lead-id="${conv.leadId}" data-session-id="${sessionAttr}">
      <div class="d-flex justify-content-between align-items-start">
        <div class="conversation-name">
          <strong>${name}</strong>
          ${showAccount ? `<div class="conversation-account small text-primary">${account}</div>` : ''}
        </div>
        <span class="conversation-time small text-muted">${time}</span>
      </div>
      <div class="d-flex justify-content-between align-items-center mt-1">
        <span class="conversation-preview small text-muted">${preview}</span>
        ${unread ? `<span class="badge rounded-pill text-bg-primary">${conv.unreadCount}</span>` : ''}
      </div>
      <div class="mt-1">${Utils.statusBadge(conv.status)}</div>
    </button>
  `;
};

const renderAccountTabBadge = (count) =>
  count > 0 ? `<span class="inbox-account-tab-badge">${count > 99 ? '99+' : count}</span>` : '';

const renderAccountTabs = () => {
  const tabs = document.getElementById('inboxAccountTabs');

  if (!tabs) {
    return;
  }

  const allUnread = unreadBySession.all ?? 0;
  const allActive = activeAccountTab === 'all' ? 'active' : '';

  const accountTabs = whatsappSessions
    .map((session) => {
      const tabId = String(session.sessionId);
      const active = activeAccountTab === tabId ? 'active' : '';
      const unread = unreadBySession[tabId] ?? 0;
      const title = Utils.escapeHtml(
        `${session.displayName || session.sessionKey}${session.phoneNumber ? ` · ${session.phoneNumber}` : ''}`,
      );
      const statusClass = session.status === 'READY' ? 'ready' : '';

      return `
        <button
          type="button"
          class="inbox-account-tab ${active}"
          data-account-tab="${tabId}"
          title="${title}"
          aria-label="${title}"
        >
          ${renderAccountTabBadge(unread)}
          <i class="bi bi-whatsapp inbox-account-tab-icon"></i>
          <span class="inbox-account-tab-label">${Utils.escapeHtml(tabShortLabel(session))}</span>
          <span class="inbox-account-tab-status ${statusClass}" title="${Utils.escapeHtml(session.status || 'UNKNOWN')}"></span>
        </button>
      `;
    })
    .join('');

  tabs.innerHTML = `
    <button
      type="button"
      class="inbox-account-tab ${allActive}"
      data-account-tab="all"
      title="All WhatsApp accounts"
      aria-label="All WhatsApp accounts"
    >
      ${renderAccountTabBadge(allUnread)}
      <i class="bi bi-inboxes inbox-account-tab-icon"></i>
      <span class="inbox-account-tab-label">All</span>
    </button>
    ${accountTabs}
  `;

  tabs.querySelectorAll('[data-account-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      switchAccountTab(button.dataset.accountTab);
    });
  });
};

const clearChatPanel = () => {
  activeLeadId = null;
  activeLead = null;
  activeSessionId = undefined;
  activeReplySessionId = null;

  document.getElementById('inboxChat').innerHTML = `
    <div class="inbox-empty-state">
      <i class="bi bi-chat-left-text display-4 text-muted"></i>
      <p class="text-muted mt-3">Select a conversation to start</p>
    </div>
  `;
  document.getElementById('inboxDetails')?.classList.add('d-none');
};

const switchAccountTab = (tabId) => {
  if (activeAccountTab === tabId) {
    return;
  }

  activeAccountTab = tabId;
  inboxPage = 1;

  if (activeLeadId && tabId !== 'all' && sessionIdKey(activeSessionId) !== tabId) {
    clearChatPanel();
  }

  renderAccountTabs();
  loadConversations().catch((error) => Utils.showAlert('pageAlert', error.message));
};

const loadUnreadBySession = async () => {
  try {
    const res = await Api.get('/api/inbox/unread-by-session');
    unreadBySession = { all: res.data?.total ?? 0 };

    Utils.asArray(res.data?.sessions).forEach((entry) => {
      unreadBySession[sessionIdKey(entry.whatsappSessionId)] = entry.count ?? 0;
    });
  } catch {
    unreadBySession = { all: 0 };
  }

  renderAccountTabs();
};

const bindConversationListClicks = (list) => {
  list.querySelectorAll('[data-lead-id]').forEach((button) => {
    Utils.preventFocusScroll(button);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openConversation(Number(button.dataset.leadId), parseSessionId(button.dataset.sessionId));
    });
  });
};

const refreshConversationListSelection = () => {
  document.querySelectorAll('.inbox-conversation-item').forEach((button) => {
    const leadId = Number(button.dataset.leadId);
    const sessionId = parseSessionId(button.dataset.sessionId);
    button.classList.toggle('active', isActiveThread(leadId, sessionId));
  });
};

const markConversationReadInList = (leadId, sessionId) => {
  const sessionAttr = sessionIdKey(sessionId);
  const button = document.querySelector(
    `.inbox-conversation-item[data-lead-id="${leadId}"][data-session-id="${sessionAttr}"]`,
  );
  button?.querySelector('.badge.rounded-pill')?.remove();
};

const updateActiveConversationInList = (lead) => {
  refreshConversationListSelection();
  markConversationReadInList(lead.id, activeSessionId);

  const sessionAttr = sessionIdKey(activeSessionId);
  const button = document.querySelector(
    `.inbox-conversation-item[data-lead-id="${lead.id}"][data-session-id="${sessionAttr}"]`,
  );
  const statusRows = button?.querySelectorAll('.mt-1');

  if (statusRows?.length && lead.status) {
    statusRows[statusRows.length - 1].innerHTML = Utils.statusBadge(lead.status);
  }
};

const loadConversations = async (options = {}) => {
  const list = document.getElementById('conversationList');
  const { preserveScroll = false, silent = false } = options;
  const hasExistingList = list?.querySelector('.inbox-conversation-item') != null;
  const shouldPreserveScroll = preserveScroll || silent || hasExistingList;
  const savedScrollTop = shouldPreserveScroll ? list?.scrollTop ?? 0 : null;

  if (!silent) {
    list.innerHTML = '<div class="text-center text-muted py-4">Loading...</div>';
  }

  const response = await Api.get(`/api/inbox/conversations?${buildQuery(getInboxFilters())}`);
  const conversations = Utils.asArray(response.data);

  list.innerHTML = conversations.length
    ? conversations.map(renderConversationItem).join('')
    : '<div class="text-center text-muted py-4">No conversations</div>';

  bindConversationListClicks(list);

  if (savedScrollTop != null) {
    list.scrollTop = savedScrollTop;
  }

  Utils.renderPagination('inboxPagination', response.meta, (page) => {
    inboxPage = page;
    loadConversations({ preserveScroll: true }).catch((error) => Utils.showAlert('pageAlert', error.message));
  });
};

const renderMessageContent = (message) => Utils.renderWhatsAppMessageContent(message);

const renderReplySessionOptions = (selectedId = null) => {
  const readySessions = whatsappSessions.filter((s) => s.status === 'READY' || s.sessionId === selectedId);

  if (!readySessions.length) {
    return '<option value="">No connected WhatsApp account</option>';
  }

  return readySessions
    .map((s) => {
      const label = Utils.escapeHtml(
        `${s.displayName || s.sessionKey}${s.phoneNumber ? ` (${s.phoneNumber})` : ''}`,
      );
      const selected = Number(s.sessionId) === Number(selectedId) ? 'selected' : '';
      return `<option value="${s.sessionId}" ${selected}>${label}</option>`;
    })
    .join('');
};

const renderChat = (messages) => {
  const chat = document.getElementById('inboxChat');
  const items = Utils.asArray(messages);

  chat.innerHTML = `
    <div class="inbox-chat-header" id="chatHeader"></div>
    <div class="inbox-messages" id="chatMessages">
      ${items.length ? items.map((m) => `
        <div class="message-bubble ${m.direction === 'OUTBOUND' ? 'outbound' : 'inbound'}">
          ${renderMessageContent(m)}
          <div class="message-meta">${Utils.formatDate(m.messageTimestamp)}</div>
        </div>
      `).join('') : '<div class="text-center text-muted py-4">No messages yet</div>'}
    </div>
    <div class="inbox-compose">
      <div class="mb-2">
        <label class="form-label small mb-1" for="replySessionSelect">Reply from</label>
        <select class="form-select form-select-sm" id="replySessionSelect">
          ${renderReplySessionOptions(activeReplySessionId)}
        </select>
      </div>
      <div class="input-group">
        <select class="form-select form-select-sm" id="templateSelect" style="max-width:140px">
          <option value="">Template</option>
          ${templates.map((t) => `<option value="${t.id}">${Utils.escapeHtml(t.title)}</option>`).join('')}
        </select>
        <textarea class="form-control" id="composeInput" rows="1" placeholder="Type a message..."></textarea>
        <button class="btn btn-primary" id="sendBtn" type="button"><i class="bi bi-send"></i></button>
      </div>
    </div>
  `;

  const messagesEl = document.getElementById('chatMessages');
  messagesEl?.scrollTo(0, messagesEl.scrollHeight);
  isolatePanelScroll(messagesEl);

  document.getElementById('sendBtn')?.addEventListener('click', sendMessage);
  document.getElementById('replySessionSelect')?.addEventListener('change', async (e) => {
    if (!activeLeadId) return;
    const value = e.target.value ? Number(e.target.value) : null;
    activeReplySessionId = value;
    await Api.patch(`/api/leads/${activeLeadId}`, { replySessionId: value });
  });
  document.getElementById('composeInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  document.getElementById('templateSelect')?.addEventListener('change', async (e) => {
    const id = e.target.value;
    if (!id) return;
    const template = templates.find((t) => String(t.id) === id);
    if (template && activeLead) {
      document.getElementById('composeInput').value = Utils.applyTemplateForLead(template.body, activeLead);
    }
  });
};

const sendMessage = async () => {
  const input = document.getElementById('composeInput');
  const body = input?.value.trim();
  if (!body || !activeLeadId) return;

  const btn = document.getElementById('sendBtn');
  btn.disabled = true;

  try {
    const replySessionId = document.getElementById('replySessionSelect')?.value
      ? Number(document.getElementById('replySessionSelect').value)
      : activeReplySessionId;

    await Api.post(`/api/leads/${activeLeadId}/messages`, {
      body,
      replySessionId: replySessionId || undefined,
    });
    input.value = '';
    await loadChatMessages(activeLeadId, activeSessionId);
    await loadConversations({ silent: true });
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  } finally {
    btn.disabled = false;
  }
};

const loadChatMessages = async (leadId, sessionId) => {
  const params = new URLSearchParams({ page: 1, limit: 100 });

  if (sessionId !== undefined) {
    params.set('whatsappSessionId', sessionId === null ? 'null' : sessionId);
  }

  const response = await Api.get(`/api/leads/${leadId}/messages?${params}`);
  renderChat(response.data);
  await Api.post(`/api/leads/${leadId}/read${buildSessionQuery(sessionId)}`, {});
  await loadUnreadBySession();
};

const renderDetails = (lead) => {
  document.getElementById('inboxDetails')?.classList.remove('d-none');
  document.getElementById('detailLeadName').textContent = Utils.displayLeadName(lead);
  document.getElementById('detailLeadLink').href = `/leads/${lead.id}`;

  const statusEl = document.getElementById('detailStatus');
  statusEl.innerHTML = getStatusOptions().map(
    (s) => `<option value="${s.value}" ${lead.status === s.value ? 'selected' : ''}>${Utils.escapeHtml(s.label)}</option>`,
  ).join('');

  const assigneeEl = document.getElementById('detailAssignee');
  assigneeEl.innerHTML =
    '<option value="">Unassigned</option>' +
    users.map(
      (u) => `<option value="${u.id}" ${lead.assignedToId === u.id ? 'selected' : ''}>${Utils.escapeHtml(u.name)}</option>`,
    ).join('');

  const leadLabels = (lead.labels ?? []).map((l) => l.label);
  document.getElementById('detailLabels').innerHTML = leadLabels
    .map(
      (l) => `
      <span class="badge" style="background:${Utils.escapeHtml(l.color)}">
        ${Utils.escapeHtml(l.name)}
        <button type="button" class="btn-close btn-close-white btn-sm ms-1" data-remove-label="${l.id}" aria-label="Remove"></button>
      </span>
    `,
    )
    .join('');

  document.getElementById('detailLabelAdd').innerHTML =
    '<option value="">Add label...</option>' +
    labels
      .filter((l) => !leadLabels.some((ll) => ll.id === l.id))
      .map((l) => `<option value="${l.id}">${Utils.escapeHtml(l.name)}</option>`)
      .join('');

  document.querySelectorAll('[data-remove-label]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await Api.delete(`/api/leads/${lead.id}/labels/${btn.dataset.removeLabel}`);
      await openConversation(lead.id, activeSessionId);
    });
  });
};

const loadNotes = async (leadId) => {
  const response = await Api.get(`/api/leads/${leadId}/notes`);
  const notes = Utils.asArray(response.data);
  document.getElementById('detailNotes').innerHTML = notes.length
    ? notes
        .map(
          (n) => `
        <div class="note-item small border rounded p-2 mb-1">
          <div>${Utils.escapeHtml(n.content)}</div>
          <div class="text-muted">${Utils.escapeHtml(n.user?.name || 'User')} · ${Utils.formatRelative(n.createdAt)}</div>
        </div>
      `,
        )
        .join('')
    : '<div class="text-muted small">No notes</div>';
};

const openConversation = async (leadId, sessionId) => {
  activeLeadId = leadId;
  activeSessionId = sessionId;

  const [leadRes] = await Promise.all([
    Api.get(`/api/leads/${leadId}`),
    loadChatMessages(leadId, sessionId),
  ]);

  const lead = leadRes.data;
  activeLead = lead;
  const threadSession = whatsappSessions.find((s) => Number(s.sessionId) === Number(sessionId));
  activeReplySessionId = sessionId ?? lead.replySessionId ?? null;

  if (sessionId && activeReplySessionId !== lead.replySessionId) {
    await Api.patch(`/api/leads/${leadId}`, { replySessionId: activeReplySessionId }).catch(() => {});
  }

  const account = Utils.escapeHtml(
    accountLabel(threadSession || lead.replySession || { sessionKey: 'WhatsApp' }),
  );

  document.getElementById('chatHeader').innerHTML = `
    <div>
      <strong>${Utils.escapeHtml(Utils.displayLeadName(lead))}</strong>
      <div class="small text-muted">${Utils.escapeHtml(lead.phone)}</div>
      <div class="small text-primary mt-1">Account: ${account}</div>
    </div>
    <div>${Utils.statusBadge(lead.status)}</div>
  `;

  renderDetails(lead);
  await loadNotes(leadId);
  updateActiveConversationInList(lead);
};

const loadReferenceData = async () => {
  const [usersRes, labelsRes, templatesRes, waRes] = await Promise.all([
    Api.get('/api/users'),
    Api.get('/api/labels'),
    Api.get('/api/templates?active=true'),
    Api.get('/api/whatsapp/sessions').catch(() => ({ data: [] })),
  ]);

  users = Utils.asArray(usersRes.data);
  labels = Utils.asArray(labelsRes.data);
  templates = Utils.asArray(templatesRes.data);
  whatsappSessions = Utils.asArray(waRes.data);

  const assigneeFilter = document.getElementById('inboxAssigneeFilter');
  const existing = assigneeFilter.innerHTML;
  assigneeFilter.innerHTML =
    existing +
    users.map((u) => `<option value="${u.id}">${Utils.escapeHtml(u.name)}</option>`).join('');

  if (
    activeAccountTab !== 'all' &&
    !whatsappSessions.some((session) => String(session.sessionId) === activeAccountTab)
  ) {
    activeAccountTab = 'all';
  }

  await loadUnreadBySession();
};

const bindDetailEvents = () => {
  document.getElementById('detailStatus')?.addEventListener('change', async (e) => {
    if (!activeLeadId) return;
    await Api.patch(`/api/leads/${activeLeadId}/status`, { status: e.target.value });
    await openConversation(activeLeadId, activeSessionId);
  });

  document.getElementById('detailAssignee')?.addEventListener('change', async (e) => {
    if (!activeLeadId) return;
    const val = e.target.value;
    await Api.patch(`/api/leads/${activeLeadId}`, {
      assignedToId: val ? Number(val) : null,
    });
    await openConversation(activeLeadId, activeSessionId);
  });

  document.getElementById('detailLabelAdd')?.addEventListener('change', async (e) => {
    if (!activeLeadId || !e.target.value) return;
    await Api.post(`/api/leads/${activeLeadId}/labels/${e.target.value}`, {});
    e.target.value = '';
    await openConversation(activeLeadId, activeSessionId);
  });

  document.getElementById('detailNoteBtn')?.addEventListener('click', async () => {
    const input = document.getElementById('detailNoteInput');
    const content = input?.value.trim();
    if (!content || !activeLeadId) return;
    await Api.post(`/api/leads/${activeLeadId}/notes`, { content });
    input.value = '';
    await loadNotes(activeLeadId);
  });

  document.getElementById('detailTaskBtn')?.addEventListener('click', async () => {
    const title = document.getElementById('detailTaskTitle')?.value.trim();
    if (!title || !activeLeadId) return;
    await Api.post('/api/tasks', { leadId: activeLeadId, title });
    document.getElementById('detailTaskTitle').value = '';
    Utils.showAlert('pageAlert', 'Task created.', 'success');
  });
};

const bindFilters = () => {
  ['inboxSearch'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        inboxPage = 1;
        loadConversations().catch((error) => Utils.showAlert('pageAlert', error.message));
      }, 300);
    });
  });

  ['inboxStatusFilter', 'inboxAssigneeFilter', 'inboxUnreadOnly'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      inboxPage = 1;
      loadConversations().catch((error) => Utils.showAlert('pageAlert', error.message));
    });
  });
};

const updateUnreadBadge = async () => {
  try {
    const res = await Api.get('/api/inbox/unread-count');
    const badge = document.getElementById('sidebarUnreadBadge');
    const count = res.data?.count ?? 0;
    if (badge) {
      badge.textContent = count;
      badge.classList.toggle('d-none', count === 0);
    }
  } catch {
    // ignore
  }
};

const isolatePanelScroll = (element) => {
  if (!element) return;

  element.addEventListener(
    'wheel',
    (event) => {
      event.stopPropagation();
    },
    { passive: true },
  );
};

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();
  bindDetailEvents();
  bindFilters();

  isolatePanelScroll(document.getElementById('conversationList'));
  isolatePanelScroll(document.getElementById('inboxDetails'));
  isolatePanelScroll(document.getElementById('inboxAccountTabs'));

  Sse.on('message.new', async (payload) => {
    await Promise.all([updateUnreadBadge(), loadUnreadBySession()]);
    await loadConversations({ silent: true });

    if (!activeLeadId || payload.leadId !== activeLeadId) {
      return;
    }

    const msgSessionId = payload.message?.whatsappSessionId ?? null;

    if (sessionIdKey(activeSessionId) === sessionIdKey(msgSessionId)) {
      await loadChatMessages(activeLeadId, activeSessionId);
    }
  });

  try {
    await Utils.loadCurrentUser();
    await Utils.loadBusinessNameBlocklist();
    Utils.populateStatusSelect(document.getElementById('inboxStatusFilter'), { includeAll: true });
    await loadReferenceData();
    await loadConversations();
    await updateUnreadBadge();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
