const STATUS_LABELS = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUOTATION_SENT: 'Quotation Sent',
  WON: 'Won',
  LOST: 'Lost',
};

const Utils = {
  businessNameBlocklist: new Set(),

  async loadBusinessNameBlocklist() {
    try {
      const response = await Api.get('/api/settings/business-names');
      this.businessNameBlocklist = new Set(Utils.asArray(response.data).map((name) => name.toLowerCase()));
    } catch {
      this.businessNameBlocklist = new Set(['synet formation2', 'synet academy', 'synet formation']);
    }
  },

  isBusinessOwnedDisplayName(name) {
    if (!name || typeof name !== 'string') {
      return false;
    }

    return this.businessNameBlocklist.has(name.trim().toLowerCase().replace(/\s+/g, ' '));
  },
  escapeHtml(value) {
    if (value === null || value === undefined) {
      return '';
    }

    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString();
  },

  formatRelative(value) {
    if (!value) return '—';
    const date = new Date(value);
    const diff = Date.now() - date.getTime();
    const minutes = Math.floor(diff / 60000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;

    return date.toLocaleDateString();
  },

  statusBadge(status) {
    const stage = this.pipelineStages?.[status];
    const label = stage?.name ?? STATUS_LABELS[status] ?? status;
    const color = stage?.color ?? '#64748b';

    return `<span class="status-badge" style="background:${this.escapeHtml(color)}22;color:${this.escapeHtml(color)}">${this.escapeHtml(label)}</span>`;
  },

  leadName(lead) {
    return this.escapeHtml(lead?.name || lead?.phone || 'Unknown Lead');
  },

  asArray(data) {
    return Array.isArray(data) ? data : [];
  },

  showAlert(containerId, message, type = 'danger') {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `
      <div class="alert alert-${type} alert-dismissible fade show" role="alert">
        ${this.escapeHtml(message)}
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
      </div>
    `;
  },

  renderPagination(container, meta, onPageChange) {
    const el = typeof container === 'string' ? document.getElementById(container) : container;
    if (!el || !meta) {
      if (el) el.innerHTML = '';
      return;
    }

    const { page, totalPages, total, limit } = meta;
    const start = total === 0 ? 0 : (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);

    el.innerHTML = `
      <div class="pagination-bar">
        <div class="text-muted small">Showing ${start}-${end} of ${total}</div>
        <div class="btn-group">
          <button type="button" class="btn btn-outline-secondary btn-sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Previous</button>
          <button type="button" class="btn btn-outline-secondary btn-sm" disabled>Page ${page} / ${totalPages}</button>
          <button type="button" class="btn btn-outline-secondary btn-sm" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;

    el.querySelectorAll('[data-page]:not([disabled])').forEach((button) => {
      button.addEventListener('click', () => {
        const nextPage = Number(button.dataset.page);
        if (!Number.isNaN(nextPage) && nextPage >= 1) {
          onPageChange(nextPage);
        }
      });
    });
  },

  bindSidebar() {
    const toggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('appSidebar');

    toggle?.addEventListener('click', () => {
      sidebar?.classList.toggle('show');
    });
  },

  bindLogout() {
    document.getElementById('logoutBtn')?.addEventListener('click', async () => {
      try {
        await Api.post('/api/auth/logout', {});
      } finally {
        window.location.href = '/login';
      }
    });
  },

  async updateUnreadBadge() {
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
  },

  async loadPipelineStages() {
    try {
      const response = await Api.get('/api/pipeline/stages');
      const stages = this.asArray(response.data);
      this.pipelineStagesList = stages;
      this.pipelineStages = Object.fromEntries(stages.map((stage) => [stage.key, stage]));
      return stages;
    } catch {
      this.pipelineStagesList = [];
      this.pipelineStages = {};
      return [];
    }
  },

  populateStatusSelect(selectEl, { includeAll = false, selected = '' } = {}) {
    if (!selectEl) return;

    const stages = this.pipelineStagesList ?? [];

    selectEl.innerHTML =
      (includeAll ? '<option value="">All statuses</option>' : '') +
      stages
        .map(
          (stage) =>
            `<option value="${this.escapeHtml(stage.key)}" ${stage.key === selected ? 'selected' : ''}>${this.escapeHtml(stage.name)}</option>`,
        )
        .join('');
  },

  async loadCurrentUser() {
    try {
      const response = await Api.get('/api/auth/me');
      const nameEl = document.getElementById('currentUserName');
      if (nameEl) nameEl.textContent = response.data.user.name;
      await Promise.all([this.updateUnreadBadge(), this.loadPipelineStages()]);
    } catch {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/login?redirect=${returnUrl}`;
    }
  },

  getPageLeadId() {
    const root = document.getElementById('leadDetailRoot');
    const value = Number(root?.dataset?.leadId);
    return Number.isInteger(value) && value > 0 ? value : null;
  },

  getMediaKind(message) {
    const type = String(message?.mediaType || '').toLowerCase();
    const url = String(message?.mediaUrl || '');
    const extension = url.split('.').pop()?.toLowerCase() || '';

    if (type === 'image' || type === 'sticker' || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension)) {
      return 'image';
    }

    if (type === 'video' || ['mp4', 'webm', 'mov', 'mkv'].includes(extension)) {
      return 'video';
    }

    if (
      type === 'audio' ||
      type === 'ptt' ||
      type === 'voice' ||
      ['ogg', 'opus', 'mp3', 'm4a', 'wav', 'aac', 'webm'].includes(extension)
    ) {
      return 'audio';
    }

    if (type === 'document' || type === 'application') {
      return 'document';
    }

    if (type === 'album') {
      return 'file';
    }

    return message?.mediaUrl ? 'file' : type ? 'file' : null;
  },

  mediaTypeLabel(mediaType) {
    const type = String(mediaType || '').toLowerCase();

    return (
      {
        image: 'Image',
        sticker: 'Sticker',
        video: 'Video',
        audio: 'Voice message',
        ptt: 'Voice message',
        document: 'Document',
        album: 'Album',
      }[type] || 'Media'
    );
  },

  messagePreviewText(message, fallback = 'No messages') {
    const rawBody = String(message?.body ?? '').trim();

    if (rawBody && !this.isPlaceholderMediaBody(rawBody)) {
      return rawBody;
    }

    if (message?.mediaType || message?.mediaUrl) {
      return this.mediaTypeLabel(message?.mediaType);
    }

    return fallback;
  },

  isPlaceholderMediaBody(body) {
    return /^\[[^\]]+\]$/.test(String(body ?? '').trim());
  },

  renderWhatsAppMessageContent(message) {
    const mediaKind = this.getMediaKind(message);
    const rawUrl = message?.mediaUrl;
    const hasFile =
      rawUrl && rawUrl !== '__unavailable__' && !String(rawUrl).startsWith('__');
    const url = hasFile ? this.escapeHtml(rawUrl) : null;
    const rawBody = String(message?.body ?? '').trim();
    const isPlaceholder = this.isPlaceholderMediaBody(rawBody);
    const body = isPlaceholder ? '' : this.escapeHtml(rawBody);

    if (!url) {
      if (mediaKind) {
        const friendly = {
          image: 'Image',
          video: 'Video',
          audio: 'Voice message',
          document: 'Document',
          file: this.mediaTypeLabel(message?.mediaType),
        }[mediaKind];

        const hint =
          rawUrl === '__unavailable__'
            ? 'Media is no longer available from WhatsApp'
            : 'Media file not downloaded yet';

        return `
          <div class="message-media-placeholder">
            <i class="bi bi-paperclip"></i> ${friendly}
            ${body ? `<div class="mt-1">${body}</div>` : ''}
            <div class="small text-muted mt-1">${hint}</div>
          </div>
        `;
      }

      if (body) {
        return `<div>${body}</div>`;
      }

      return '';
    }

    if (mediaKind === 'image') {
      return `
        <img src="${url}" class="message-media img-fluid rounded mb-1" alt="WhatsApp image" loading="lazy">
        ${body ? `<div>${body}</div>` : ''}
      `;
    }

    if (mediaKind === 'video') {
      return `
        <video src="${url}" class="message-media w-100 rounded mb-1" controls playsinline preload="metadata"></video>
        ${body ? `<div>${body}</div>` : ''}
      `;
    }

    if (mediaKind === 'audio') {
      return `
        <audio src="${url}" class="message-audio w-100 mb-1" controls preload="metadata"></audio>
        ${body ? `<div>${body}</div>` : ''}
      `;
    }

    const fileName = body || rawBody || 'Download file';
    return `
      <a href="${url}" target="_blank" rel="noopener" class="message-document">
        <i class="bi bi-file-earmark-arrow-down"></i> ${this.escapeHtml(fileName)}
      </a>
    `;
  },

  renderTemplate(body, variables = {}) {
    if (!body) {
      return '';
    }

    return String(body).replace(/\{(\w+)\}/g, (_match, key) => {
      const value = variables[key];
      return value === null || value === undefined ? '' : String(value);
    });
  },

  templateVariablesForLead(lead) {
    const phone = lead?.phone ?? '';
    const rawName = lead?.name?.trim() ?? '';

    return {
      name: rawName && !this.isPhoneLikeDisplayName(rawName, phone) && !this.isBusinessOwnedDisplayName(rawName)
        ? rawName
        : '',
      phone,
      company: lead?.company ?? '',
      email: lead?.email ?? '',
      status: lead?.status ?? '',
    };
  },

  isPhoneLikeDisplayName(name, phone = null) {
    if (!name || typeof name !== 'string') {
      return true;
    }

    const trimmed = name.trim();

    if (!trimmed || trimmed.includes('@')) {
      return true;
    }

    if (/^\+?\d[\d\s().-]{7,}$/.test(trimmed)) {
      return true;
    }

    const digits = (value) => String(value ?? '').replace(/\D/g, '');
    const nameDigits = digits(trimmed);

    if (nameDigits.length >= 8 && nameDigits.length <= 15 && /^[\d\s+\-().]+$/.test(trimmed)) {
      return true;
    }

    if (phone) {
      const phoneDigits = digits(phone);

      if (phoneDigits && nameDigits === phoneDigits) {
        return true;
      }

      if (phoneDigits.length >= 8 && nameDigits.length >= 8) {
        if (phoneDigits.endsWith(nameDigits) || nameDigits.endsWith(phoneDigits)) {
          return true;
        }
      }
    }

    return false;
  },

  displayLeadName(lead) {
    const phone = lead?.phone ?? null;
    const name = lead?.name?.trim();

    if (name && !this.isPhoneLikeDisplayName(name, phone) && !this.isBusinessOwnedDisplayName(name)) {
      return name;
    }

    return phone ?? name ?? 'Unknown';
  },

  applyTemplateForLead(body, lead) {
    return this.renderTemplate(body, this.templateVariablesForLead(lead));
  },

  preventFocusScroll(element) {
    if (!element || element.dataset.focusScrollBound) {
      return;
    }

    element.dataset.focusScrollBound = '1';
    element.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        event.preventDefault();
      }
    });
  },
};

window.Utils = Utils;
