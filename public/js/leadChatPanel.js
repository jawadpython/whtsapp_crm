const LeadChatPanel = {
  activeLeadId: null,
  activeLead: null,
  whatsappSessions: [],
  templates: [],
  callbacks: {},

  async init(callbacks = {}) {
    this.callbacks = callbacks;
    this.bindShellEvents();
    await this.loadReferenceData();
    await Utils.loadPipelineStages();
    this.populateStatusSelect();
  },

  bindShellEvents() {
    document.getElementById('leadChatCloseBtn')?.addEventListener('click', () => this.close());
    document.getElementById('leadChatBackdrop')?.addEventListener('click', () => this.close());

    document.getElementById('leadChatStatus')?.addEventListener('change', async (event) => {
      if (!this.activeLeadId) return;

      const status = event.target.value;

      try {
        await Api.patch(`/api/leads/${this.activeLeadId}/status`, { status });
        this.callbacks.onStatusChange?.(this.activeLeadId, status);
        await this.refreshHeader();
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isOpen()) {
        this.close();
      }
    });
  },

  populateStatusSelect() {
    const select = document.getElementById('leadChatStatus');

    if (!select) {
      return;
    }

    select.innerHTML = Utils.asArray(Utils.pipelineStagesList)
      .map(
        (stage) =>
          `<option value="${Utils.escapeHtml(stage.key)}">${Utils.escapeHtml(stage.name)}</option>`,
      )
      .join('');
  },

  async loadReferenceData() {
    const [templatesRes, waRes] = await Promise.all([
      Api.get('/api/templates?active=true').catch(() => ({ data: [] })),
      Api.get('/api/whatsapp/sessions').catch(() => ({ data: [] })),
    ]);

    this.templates = Utils.asArray(templatesRes.data);
    this.whatsappSessions = Utils.asArray(waRes.data);
  },

  accountLabel(session) {
    return session?.displayName || session?.phoneNumber || session?.sessionKey || 'WhatsApp';
  },

  renderReplySessionOptions(selectedId = null) {
    const readySessions = this.whatsappSessions.filter(
      (session) => session.status === 'READY' || session.sessionId === selectedId,
    );

    if (!readySessions.length) {
      return '<option value="">No connected WhatsApp account</option>';
    }

    return readySessions
      .map((session) => {
        const label = Utils.escapeHtml(
          `${session.displayName || session.sessionKey}${session.phoneNumber ? ` (${session.phoneNumber})` : ''}`,
        );
        const selected = Number(session.sessionId) === Number(selectedId) ? 'selected' : '';
        return `<option value="${session.sessionId}" ${selected}>${label}</option>`;
      })
      .join('');
  },

  renderCompose(replySessionId) {
    const compose = document.getElementById('leadChatCompose');

    if (!compose) {
      return;
    }

    compose.innerHTML = `
      <div class="mb-2">
        <label class="form-label small mb-1" for="leadChatReplySession">Reply from</label>
        <select class="form-select form-select-sm" id="leadChatReplySession">
          ${this.renderReplySessionOptions(replySessionId)}
        </select>
      </div>
      <div class="input-group">
        <select class="form-select form-select-sm" id="leadChatTemplate" style="max-width:130px">
          <option value="">Template</option>
          ${this.templates.map((t) => `<option value="${t.id}">${Utils.escapeHtml(t.title)}</option>`).join('')}
        </select>
        <textarea class="form-control" id="leadChatInput" rows="2" placeholder="Type a message..."></textarea>
        <button class="btn btn-primary" id="leadChatSendBtn" type="button"><i class="bi bi-send"></i></button>
      </div>
    `;

    document.getElementById('leadChatSendBtn')?.addEventListener('click', () => this.sendMessage());
    document.getElementById('leadChatReplySession')?.addEventListener('change', async (event) => {
      if (!this.activeLeadId) return;
      const value = event.target.value ? Number(event.target.value) : null;
      await Api.patch(`/api/leads/${this.activeLeadId}`, { replySessionId: value }).catch(() => {});
    });
    document.getElementById('leadChatInput')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        this.sendMessage();
      }
    });
    document.getElementById('leadChatTemplate')?.addEventListener('change', (event) => {
      const template = this.templates.find((t) => String(t.id) === event.target.value);
      if (template && this.activeLead) {
        document.getElementById('leadChatInput').value = Utils.applyTemplateForLead(
          template.body,
          this.activeLead,
        );
      }
    });
  },

  renderMessages(messages) {
    const panel = document.getElementById('leadChatMessages');
    const items = Utils.asArray(messages);

    if (!panel) {
      return;
    }

    panel.innerHTML = items.length
      ? items
          .map(
            (message) => `
        <div class="message-bubble ${message.direction === 'OUTBOUND' ? 'outbound' : 'inbound'}">
          ${Utils.renderWhatsAppMessageContent(message)}
          <div class="message-meta">${Utils.formatDate(message.messageTimestamp)}</div>
        </div>
      `,
          )
          .join('')
      : '<div class="text-center text-muted py-4">No messages yet</div>';

    panel.scrollTop = panel.scrollHeight;
    this.isolateScroll(panel);
  },

  isolateScroll(element) {
    if (!element || element.dataset.scrollBound) {
      return;
    }

    element.dataset.scrollBound = '1';
    element.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
  },

  async refreshHeader() {
    if (!this.activeLeadId) {
      return;
    }

    const response = await Api.get(`/api/leads/${this.activeLeadId}`);
    const lead = response.data;
    const replySession =
      this.whatsappSessions.find((s) => Number(s.sessionId) === Number(lead.replySessionId)) ||
      lead.replySession;

    document.getElementById('leadChatLeadName').textContent = Utils.displayLeadName(lead);
    document.getElementById('leadChatLeadPhone').textContent = lead.phone;
    document.getElementById('leadChatAccount').textContent = this.accountLabel(replySession);
    document.getElementById('leadChatProfileLink').href = `/leads/${lead.id}`;

    const statusSelect = document.getElementById('leadChatStatus');
    if (statusSelect) {
      statusSelect.value = lead.status;
    }

    this.activeLead = lead;
    return lead;
  },

  async loadMessages(leadId) {
    const response = await Api.get(`/api/leads/${leadId}/messages?page=1&limit=100`);
    this.renderMessages(response.data);
    await Api.post(`/api/leads/${leadId}/read`, {}).catch(() => {});
    this.callbacks.onMessagesRead?.(leadId);
  },

  async sendMessage() {
    const input = document.getElementById('leadChatInput');
    const body = input?.value.trim();

    if (!body || !this.activeLeadId) {
      return;
    }

    const sendBtn = document.getElementById('leadChatSendBtn');
    sendBtn.disabled = true;

    try {
      const replySessionId = document.getElementById('leadChatReplySession')?.value
        ? Number(document.getElementById('leadChatReplySession').value)
        : null;

      await Api.post(`/api/leads/${this.activeLeadId}/messages`, {
        body,
        replySessionId: replySessionId || undefined,
      });

      input.value = '';
      await this.loadMessages(this.activeLeadId);
    } catch (error) {
      Utils.showAlert('pageAlert', error.message);
    } finally {
      sendBtn.disabled = false;
    }
  },

  isOpen() {
    return !document.getElementById('leadChatFloat')?.classList.contains('d-none');
  },

  async open(leadId) {
    this.activeLeadId = leadId;
    const shell = document.getElementById('leadChatFloat');
    shell?.classList.remove('d-none');
    shell?.setAttribute('aria-hidden', 'false');

    document.getElementById('leadChatMessages').innerHTML =
      '<div class="text-center text-muted py-4">Loading...</div>';

    const lead = await this.refreshHeader();
    this.renderCompose(lead.replySessionId ?? null);
    await this.loadMessages(leadId);
  },

  close() {
    this.activeLeadId = null;
    this.activeLead = null;
    const shell = document.getElementById('leadChatFloat');
    shell?.classList.add('d-none');
    shell?.setAttribute('aria-hidden', 'true');
    this.callbacks.onClose?.();
  },

  async handleNewMessage(payload) {
    if (!this.activeLeadId || payload.leadId !== this.activeLeadId) {
      return;
    }

    await this.loadMessages(this.activeLeadId);
  },
};
