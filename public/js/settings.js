let waPollTimer = null;
let lastWaStatuses = [];
let currentPollInterval = 10000;

const getWaPollInterval = (sessions) => {
  if (!sessions?.length) return 10000;
  const needsFastPoll = sessions.some(
    (s) =>
      s.status !== 'READY' ||
      s.isInitializing ||
      s.isReconnecting ||
      s.status === 'QR_PENDING' ||
      s.isHistorySyncing ||
      s.isMediaSyncing,
  );
  return needsFastPoll ? 3000 : 15000;
};

const formatWaStatusText = (status) => {
  if (status.status === 'READY') return 'Connected';
  if (status.status === 'QR_PENDING') return 'Awaiting QR Scan';
  if (status.isReconnecting && status.reconnectInMs != null) {
    return `Reconnecting in ${Math.max(1, Math.ceil(status.reconnectInMs / 1000))}s...`;
  }
  if (status.status === 'CONNECTING' || status.isInitializing) {
    const secs = status.connectingForMs ? Math.round(status.connectingForMs / 1000) : null;
    return secs ? `Connecting (${secs}s)...` : 'Connecting...';
  }
  if (status.reconnectExhausted) return 'Reconnect failed';
  return 'Disconnected';
};

const renderAccountCard = (status) => {
  const title = Utils.escapeHtml(status.displayName || status.sessionKey);
  const statusText = formatWaStatusText(status);
  const dotClass =
    status.status === 'READY'
      ? 'ready'
      : status.status === 'QR_PENDING' || status.status === 'CONNECTING' || status.isInitializing
        ? 'qr'
        : 'error';

  const historyText =
    status.isHistorySyncing && status.historySyncProgress
      ? `Importing ${status.historySyncProgress.chatsProcessed}/${status.historySyncProgress.chatsTotal} chats`
      : status.historySyncStatus === 'partial'
        ? `Paused at ${status.historySyncProgress?.chatsProcessed ?? '?'}/${status.historySyncProgress?.chatsTotal ?? '?'} — click Import to resume`
        : status.historySyncStatus === 'interrupted'
          ? `Interrupted at ${status.historySyncProgress?.chatsProcessed ?? '?'}/${status.historySyncProgress?.chatsTotal ?? '?'} — click Import to resume`
          : status.historySyncStatus === 'completed'
            ? 'History imported'
            : status.historySyncStatus === 'failed'
              ? 'Import failed — click Import to retry'
              : 'Runs when connected';

  const mediaText =
    status.isMediaSyncing
      ? 'Downloading media...'
      : status.missingMediaCount > 0
        ? `${status.missingMediaCount} files pending`
        : 'All media downloaded';

  return `
    <div class="border rounded p-3 wa-account-card" data-session-key="${Utils.escapeHtml(status.sessionKey)}">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div>
          <div class="d-flex align-items-center gap-2">
            <span class="status-dot ${dotClass}"></span>
            <strong>${title}</strong>
          </div>
          <div class="small text-muted">${statusText}</div>
        </div>
        <div class="d-flex gap-1 flex-wrap">
          <button type="button" class="btn btn-sm btn-outline-primary" data-wa-reconnect="${Utils.escapeHtml(status.sessionKey)}">Reconnect</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" data-wa-sync="${Utils.escapeHtml(status.sessionKey)}">Import</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" data-wa-media="${Utils.escapeHtml(status.sessionKey)}">Media</button>
        </div>
      </div>
      <dl class="row mb-0 settings-dl small">
        <dt class="col-sm-4">Phone</dt><dd class="col-sm-8">${Utils.escapeHtml(status.phoneNumber || '—')}</dd>
        <dt class="col-sm-4">Last Connected</dt><dd class="col-sm-8">${Utils.formatDate(status.lastConnectedAt)}</dd>
        <dt class="col-sm-4">History</dt><dd class="col-sm-8">${Utils.escapeHtml(historyText)}</dd>
        <dt class="col-sm-4">Media</dt><dd class="col-sm-8">${Utils.escapeHtml(mediaText)}</dd>
      </dl>
      ${
        status.lastError
          ? `<div class="alert alert-warning small mt-2 mb-0 py-2">${Utils.escapeHtml(status.lastError)}</div>`
          : ''
      }
      <div class="wa-qr-section mt-3 d-none" data-qr-for="${Utils.escapeHtml(status.sessionKey)}">
        <p class="text-muted small mb-2">Scan with WhatsApp on this phone:</p>
        <img class="qr-image wa-qr-image" alt="WhatsApp QR Code">
      </div>
    </div>
  `;
};

const loadQrForSession = async (sessionKey) => {
  const response = await Api.get(`/api/whatsapp/sessions/${encodeURIComponent(sessionKey)}/qr`);
  const card = document.querySelector(`.wa-account-card[data-session-key="${sessionKey}"]`);
  const qrSection = card?.querySelector(`.wa-qr-section[data-qr-for="${sessionKey}"]`);
  const qrImage = qrSection?.querySelector('.wa-qr-image');

  if (response.data?.qr && qrSection && qrImage) {
    qrImage.src = response.data.qr;
    qrSection.classList.remove('d-none');
  } else {
    qrSection?.classList.add('d-none');
  }
};

const renderWhatsAppAccounts = async (sessions) => {
  lastWaStatuses = Utils.asArray(sessions);
  const list = document.getElementById('waAccountsList');

  if (!list) return;

  if (!lastWaStatuses.length) {
    list.innerHTML = '<div class="text-muted">No WhatsApp accounts yet. Click Add Account.</div>';
    return;
  }

  list.innerHTML = lastWaStatuses.map(renderAccountCard).join('');

  list.querySelectorAll('[data-wa-reconnect]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await Api.post(`/api/whatsapp/sessions/${encodeURIComponent(btn.dataset.waReconnect)}/reconnect`, {});
        Utils.showAlert('pageAlert', 'Reconnect started.', 'success');
        await loadWhatsAppAccounts();
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      } finally {
        btn.disabled = false;
      }
    });
  });

  list.querySelectorAll('[data-wa-sync]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await Api.post(`/api/whatsapp/sessions/${encodeURIComponent(btn.dataset.waSync)}/sync-history`, {});
        Utils.showAlert('pageAlert', 'History import started.', 'success');
        setTimeout(() => loadWhatsAppAccounts(), 1500);
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      } finally {
        btn.disabled = false;
      }
    });
  });

  list.querySelectorAll('[data-wa-media]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await Api.post(`/api/whatsapp/sessions/${encodeURIComponent(btn.dataset.waMedia)}/sync-media`, {});
        Utils.showAlert(
          'pageAlert',
          'Media download started. Images and voice notes will appear as files are fetched.',
          'success',
        );
        setTimeout(() => loadWhatsAppAccounts(), 1500);
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      } finally {
        btn.disabled = false;
      }
    });
  });

  await Promise.all(
    lastWaStatuses
      .filter((s) => s.status === 'QR_PENDING')
      .map((s) => loadQrForSession(s.sessionKey).catch(() => {})),
  );
};

const loadWhatsAppAccounts = async () => {
  const response = await Api.get('/api/whatsapp/sessions');
  await renderWhatsAppAccounts(response.data);
  return response.data;
};

const scheduleWaPoll = (intervalMs = getWaPollInterval(lastWaStatuses)) => {
  clearInterval(waPollTimer);
  currentPollInterval = intervalMs;
  waPollTimer = setInterval(async () => {
    try {
      await loadWhatsAppAccounts();
      const nextInterval = getWaPollInterval(lastWaStatuses);
      if (nextInterval !== currentPollInterval) {
        scheduleWaPoll(nextInterval);
      }
    } catch (error) {
      Utils.showAlert('pageAlert', error.message);
    }
  }, intervalMs);
};

const stopWaPoll = () => {
  clearInterval(waPollTimer);
  waPollTimer = null;
};

const startWaStatusEvents = () => {
  if (window.Sse) {
    Sse.on('whatsapp.status', () => {
      loadWhatsAppAccounts().catch(() => {});
    });
  }
};

document.getElementById('addWhatsAppAccountBtn')?.addEventListener('click', async () => {
  const displayName = window.prompt('Account name (e.g. Sales, Support):');
  if (!displayName?.trim()) return;

  try {
    await Api.post('/api/whatsapp/sessions', { displayName: displayName.trim() });
    Utils.showAlert('pageAlert', 'Account added. Scan QR code when it appears.', 'success');
    await loadWhatsAppAccounts();
    scheduleWaPoll(getWaPollInterval(lastWaStatuses));
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('downloadAllMediaBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('downloadAllMediaBtn');
  btn.disabled = true;

  try {
    const response = await Api.post('/api/whatsapp/sync-all-media', {});
    const pending = response.data?.pending ?? 0;
    Utils.showAlert(
      'pageAlert',
      pending > 0
        ? `Downloading ${pending} media files in the background. Refresh inbox/pipeline chats in a few minutes.`
        : 'No pending media files found.',
      'success',
    );
    setTimeout(() => loadWhatsAppAccounts(), 1500);
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('clearAndReimportBtn')?.addEventListener('click', async () => {
  const confirmed = window.confirm(
    'Delete ALL messages from the CRM and re-import from every connected WhatsApp account?\n\nLeads are kept. This cannot be undone.',
  );

  if (!confirmed) return;

  const btn = document.getElementById('clearAndReimportBtn');
  btn.disabled = true;

  try {
    const response = await Api.post('/api/whatsapp/clear-and-reimport', {});
    const count = response.data?.messagesDeleted ?? 0;
    const targets = Utils.asArray(response.data?.importStartedFor);
    Utils.showAlert(
      'pageAlert',
      `Cleared ${count} messages. Re-import started for ${targets.length} connected account(s).`,
      'success',
    );
    await renderWhatsAppAccounts(response.data?.sessions ?? []);
    scheduleWaPoll(3000);
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  } finally {
    btn.disabled = false;
  }
});

const loadProfile = async () => {
  const response = await Api.get('/api/auth/me');
  const user = response.data.user;

  document.getElementById('profilePanel').innerHTML = `
    <dl class="row mb-0 settings-dl">
      <dt class="col-sm-4">Name</dt><dd class="col-sm-8">${Utils.escapeHtml(user.name)}</dd>
      <dt class="col-sm-4">Email</dt><dd class="col-sm-8">${Utils.escapeHtml(user.email)}</dd>
      <dt class="col-sm-4">Role</dt><dd class="col-sm-8">${Utils.escapeHtml(user.role)}</dd>
      <dt class="col-sm-4">Member Since</dt><dd class="col-sm-8">${Utils.formatDate(user.createdAt)}</dd>
    </dl>
  `;
};

document.getElementById('passwordForm')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    currentPassword: document.getElementById('currentPassword').value,
    newPassword: document.getElementById('newPassword').value,
    confirmPassword: document.getElementById('confirmPassword').value,
  };

  try {
    await Api.patch('/api/auth/password', payload);
    event.target.reset();
    Utils.showAlert('pageAlert', 'Password updated successfully.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

let currentUserRole = 'AGENT';

const loadCrmSettings = async () => {
  try {
    const response = await Api.get('/api/settings');
    const { business, automation } = response.data;

    document.getElementById('bizStart').value = business.hoursStart || '09:00';
    document.getElementById('bizEnd').value = business.hoursEnd || '18:00';
    document.getElementById('bizTimezone').value = business.timezone || 'Africa/Casablanca';
    document.getElementById('bizAfterHours').checked = Boolean(business.afterHoursAutoReply);
    document.getElementById('bizAfterHoursMsg').value = business.afterHoursMessage || '';
    document.getElementById('autoContacted').checked = Boolean(automation.autoContactedOnReply);
  } catch (error) {
    if (error.status !== 403) Utils.showAlert('pageAlert', error.message);
  }
};

const loadAutomationRules = async () => {
  const el = document.getElementById('automationRulesList');
  if (!el) return;

  try {
    const response = await Api.get('/api/automations');
    const rules = Utils.asArray(response.data);

    el.innerHTML = rules.length
      ? rules
          .map(
            (r) => `
        <div class="border rounded p-2 mb-2 d-flex justify-content-between align-items-center">
          <div>
            <strong>${Utils.escapeHtml(r.name)}</strong>
            <div class="text-muted">${Utils.escapeHtml(r.trigger)} → ${Utils.escapeHtml(r.action)} ${r.isActive ? '' : '(inactive)'}</div>
          </div>
          ${currentUserRole === 'ADMIN' ? `<button class="btn btn-sm btn-outline-danger" data-del-rule="${r.id}">Delete</button>` : ''}
        </div>
      `,
          )
          .join('')
      : '<div class="text-muted">No automation rules</div>';

    el.querySelectorAll('[data-del-rule]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await Api.delete(`/api/automations/${btn.dataset.delRule}`);
        await loadAutomationRules();
      });
    });
  } catch {
    el.innerHTML = '<div class="text-muted">Automation rules require admin access</div>';
  }
};

const loadLabels = async () => {
  const el = document.getElementById('labelsList');
  if (!el) return;

  const response = await Api.get('/api/labels');
  const labels = Utils.asArray(response.data);

  el.innerHTML = labels.length
    ? labels
        .map(
          (l) => `
      <span class="badge me-1 mb-1" style="background:${Utils.escapeHtml(l.color)}">
        ${Utils.escapeHtml(l.name)}
      </span>
    `,
        )
        .join('')
    : '<div class="text-muted">No labels yet</div>';
};

document.getElementById('businessForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  try {
    await Api.patch('/api/settings/business', {
      hoursStart: document.getElementById('bizStart').value,
      hoursEnd: document.getElementById('bizEnd').value,
      timezone: document.getElementById('bizTimezone').value,
      afterHoursAutoReply: document.getElementById('bizAfterHours').checked,
      afterHoursMessage: document.getElementById('bizAfterHoursMsg').value,
    });
    Utils.showAlert('pageAlert', 'Business settings saved.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('automationSettingsForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  try {
    await Api.patch('/api/settings/automation', {
      autoContactedOnReply: document.getElementById('autoContacted').checked,
    });
    Utils.showAlert('pageAlert', 'Automation settings saved.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('addLabelBtn')?.addEventListener('click', async () => {
  const name = window.prompt('Label name:');
  if (!name) return;

  try {
    await Api.post('/api/labels', { name, color: '#2563eb' });
    await loadLabels();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

const loadPipelineStages = async () => {
  const el = document.getElementById('pipelineStagesList');
  if (!el) return;

  try {
    const response = await Api.get('/api/pipeline/stages');
    const stages = Utils.asArray(response.data);
    await Utils.loadPipelineStages();

    el.innerHTML = stages.length
      ? stages
          .map(
            (stage, index) => `
        <div class="border rounded p-2 mb-2 pipeline-stage-row" data-stage-id="${stage.id}">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div class="flex-grow-1">
              <div class="d-flex align-items-center gap-2 mb-2">
                <input type="color" class="form-control form-control-color form-control-sm pipeline-stage-color" value="${Utils.escapeHtml(stage.color)}" ${currentUserRole === 'ADMIN' ? '' : 'disabled'}>
                <input type="text" class="form-control form-control-sm pipeline-stage-name" value="${Utils.escapeHtml(stage.name)}" ${currentUserRole === 'ADMIN' ? '' : 'readonly'}>
              </div>
              <div class="small text-muted">Key: ${Utils.escapeHtml(stage.key)}</div>
              <div class="d-flex gap-3 mt-2 small">
                <label class="form-check-label">
                  <input type="checkbox" class="form-check-input pipeline-stage-won" ${stage.isWon ? 'checked' : ''} ${currentUserRole === 'ADMIN' ? '' : 'disabled'}> Won stage
                </label>
                <label class="form-check-label">
                  <input type="checkbox" class="form-check-input pipeline-stage-lost" ${stage.isLost ? 'checked' : ''} ${currentUserRole === 'ADMIN' ? '' : 'disabled'}> Lost stage
                </label>
              </div>
            </div>
            ${
              currentUserRole === 'ADMIN'
                ? `<div class="d-flex flex-column gap-1">
              <button type="button" class="btn btn-sm btn-outline-secondary" data-stage-up="${stage.id}" ${index === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-sm btn-outline-secondary" data-stage-down="${stage.id}" ${index === stages.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn btn-sm btn-outline-primary" data-stage-save="${stage.id}">Save</button>
              <button type="button" class="btn btn-sm btn-outline-danger" data-stage-del="${stage.id}">Delete</button>
            </div>`
                : ''
            }
          </div>
        </div>
      `,
          )
          .join('')
      : '<div class="text-muted">No pipeline stages configured</div>';

    if (currentUserRole === 'ADMIN') {
      el.querySelectorAll('[data-stage-save]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const row = btn.closest('.pipeline-stage-row');
          const id = Number(btn.dataset.stageSave);

          try {
            await Api.patch(`/api/pipeline/stages/${id}`, {
              name: row.querySelector('.pipeline-stage-name')?.value.trim(),
              color: row.querySelector('.pipeline-stage-color')?.value,
              isWon: row.querySelector('.pipeline-stage-won')?.checked ?? false,
              isLost: row.querySelector('.pipeline-stage-lost')?.checked ?? false,
            });
            await loadPipelineStages();
            Utils.showAlert('pageAlert', 'Pipeline stage updated.', 'success');
          } catch (error) {
            Utils.showAlert('pageAlert', error.message);
          }
        });
      });

      el.querySelectorAll('[data-stage-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!window.confirm('Delete this pipeline stage?')) return;

          try {
            await Api.delete(`/api/pipeline/stages/${btn.dataset.stageDel}`);
            await loadPipelineStages();
            Utils.showAlert('pageAlert', 'Pipeline stage deleted.', 'success');
          } catch (error) {
            Utils.showAlert('pageAlert', error.message);
          }
        });
      });

      el.querySelectorAll('[data-stage-up], [data-stage-down]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const direction = btn.dataset.stageUp ? -1 : 1;
          const currentIndex = stages.findIndex(
            (stage) => stage.id === Number(btn.dataset.stageUp || btn.dataset.stageDown),
          );
          const targetIndex = currentIndex + direction;

          if (targetIndex < 0 || targetIndex >= stages.length) return;

          const order = stages.map((stage) => stage.id);
          [order[currentIndex], order[targetIndex]] = [order[targetIndex], order[currentIndex]];

          try {
            await Api.patch('/api/pipeline/stages/reorder', { order });
            await loadPipelineStages();
          } catch (error) {
            Utils.showAlert('pageAlert', error.message);
          }
        });
      });
    }
  } catch {
    el.innerHTML = '<div class="text-muted">Pipeline stages require login</div>';
  }
};

document.getElementById('addPipelineStageBtn')?.addEventListener('click', async () => {
  const name = window.prompt('Stage name:');
  if (!name) return;

  const color = window.prompt('Color (hex):', '#2563eb') || '#2563eb';

  try {
    await Api.post('/api/pipeline/stages', { name, color });
    await loadPipelineStages();
    Utils.showAlert('pageAlert', 'Pipeline stage added.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.getElementById('addAutomationBtn')?.addEventListener('click', async () => {
  const name = window.prompt('Rule name:');
  if (!name) return;

  const keyword = window.prompt('Keyword to match (for KEYWORD trigger):', 'price');

  try {
    await Api.post('/api/automations', {
      name,
      trigger: 'KEYWORD',
      triggerData: { keywords: [keyword] },
      action: 'ADD_LABEL',
      actionData: {},
      isActive: true,
    });
    await loadAutomationRules();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    const me = await Api.get('/api/auth/me');
    currentUserRole = me.data.user.role;

    if (currentUserRole === 'ADMIN') {
      document.getElementById('clearAndReimportBtn')?.classList.remove('d-none');
      document.getElementById('addPipelineStageBtn')?.classList.remove('d-none');
    }

    document.getElementById('downloadAllMediaBtn')?.classList.remove('d-none');

    await loadProfile();
    await loadWhatsAppAccounts();
    scheduleWaPoll();
    startWaStatusEvents();
    await loadCrmSettings();
    await loadAutomationRules();
    await loadLabels();
    await loadPipelineStages();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

window.addEventListener('beforeunload', stopWaPoll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopWaPoll();
  } else {
    loadWhatsAppAccounts().catch(() => {});
    scheduleWaPoll();
    startWaStatusEvents();
  }
});
