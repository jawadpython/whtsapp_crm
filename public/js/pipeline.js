let currentUserRole = 'AGENT';
let isManageMode = false;
let pipelineColumns = [];
let cardDragActive = false;

const openLeadPanel = (leadId) => {
  if (isManageMode || cardDragActive) {
    return;
  }

  LeadChatPanel.open(leadId).catch((error) => Utils.showAlert('pageAlert', error.message));
};

const savePipelineScroll = () => {
  const columns = {};

  document.querySelectorAll('.pipeline-column-body').forEach((el) => {
    const status = el.closest('.pipeline-column')?.dataset.status;
    if (status) {
      columns[status] = el.scrollTop;
    }
  });

  const wrap = document.querySelector('.pipeline-board-wrap');

  return {
    columns,
    wrapTop: wrap?.scrollTop ?? 0,
    wrapLeft: wrap?.scrollLeft ?? 0,
  };
};

const restorePipelineScroll = (saved) => {
  if (!saved) {
    return;
  }

  document.querySelectorAll('.pipeline-column-body').forEach((el) => {
    const status = el.closest('.pipeline-column')?.dataset.status;
    if (status && saved.columns[status] != null) {
      el.scrollTop = saved.columns[status];
    }
  });

  const wrap = document.querySelector('.pipeline-board-wrap');
  if (wrap) {
    wrap.scrollTop = saved.wrapTop;
    wrap.scrollLeft = saved.wrapLeft;
  }
};

const updateLeadCardUnread = (leadId, unreadCount = 0) => {
  const card = document.querySelector(`.pipeline-card[data-lead-id="${leadId}"]`);
  if (!card) {
    return;
  }

  let badge = card.querySelector('.badge');

  if (unreadCount > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'badge text-bg-primary mt-1';
      card.appendChild(badge);
    }
    badge.textContent = unreadCount;
  } else {
    badge?.remove();
  }
};

const bindCardClicks = (board) => {
  board.querySelectorAll('.pipeline-card').forEach((card) => {
    card.addEventListener('click', (event) => {
      if (cardDragActive) {
        return;
      }
      event.preventDefault();
      openLeadPanel(Number(card.dataset.leadId));
    });
  });
};

const renderCard = (lead) => {
  const displayName = Utils.displayLeadName(lead);
  const showPhone = displayName !== lead.phone;

  return `
  <div class="pipeline-card" draggable="${isManageMode ? 'false' : 'true'}" data-lead-id="${lead.id}" data-status="${lead.status}">
    <div class="fw-semibold small">${Utils.escapeHtml(displayName)}</div>
    ${showPhone ? `<div class="text-muted small text-truncate">${Utils.escapeHtml(lead.phone)}</div>` : ''}
    ${lead.unreadCount > 0 ? `<span class="badge text-bg-primary mt-1">${lead.unreadCount}</span>` : ''}
  </div>
`;
};

const renderManageHeader = (column, leads, index, total) => {
  const color = Utils.escapeHtml(column.color || '#64748b');

  return `
    <div class="pipeline-column-header pipeline-column-header--manage" style="--stage-color:${color}">
      <div class="pipeline-column-edit">
        <div class="d-flex align-items-center gap-2 mb-2">
          <input type="color" class="form-control form-control-color form-control-sm pipeline-col-color" value="${color}" data-stage-id="${column.id}">
          <input type="text" class="form-control form-control-sm pipeline-col-name" value="${Utils.escapeHtml(column.name)}" data-stage-id="${column.id}">
        </div>
        <div class="d-flex flex-wrap gap-2 mb-2 small">
          <label class="form-check-label">
            <input type="checkbox" class="form-check-input pipeline-col-won" data-stage-id="${column.id}" ${column.isWon ? 'checked' : ''}> Won
          </label>
          <label class="form-check-label">
            <input type="checkbox" class="form-check-input pipeline-col-lost" data-stage-id="${column.id}" ${column.isLost ? 'checked' : ''}> Lost
          </label>
        </div>
        <div class="d-flex flex-wrap gap-1">
          <button type="button" class="btn btn-sm btn-outline-secondary" data-col-left="${column.id}" ${index === 0 ? 'disabled' : ''} title="Move left">←</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" data-col-right="${column.id}" ${index === total - 1 ? 'disabled' : ''} title="Move right">→</button>
          <button type="button" class="btn btn-sm btn-outline-primary" data-col-save="${column.id}">Save</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-col-del="${column.id}">Delete</button>
        </div>
      </div>
      <span class="badge text-bg-light border align-self-start">${leads.length}</span>
    </div>
  `;
};

const renderViewHeader = (column, leads) => {
  const color = Utils.escapeHtml(column.color || '#64748b');

  return `
    <div class="pipeline-column-header" style="--stage-color:${color}">
      <span class="pipeline-column-title">
        <span class="pipeline-stage-dot"></span>
        ${Utils.escapeHtml(column.name)}
      </span>
      <span class="badge text-bg-light border">${leads.length}</span>
    </div>
  `;
};

const bindDragDrop = (board) => {
  board.querySelectorAll('.pipeline-card').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      cardDragActive = true;
      e.dataTransfer.setData('leadId', card.dataset.leadId);
      e.dataTransfer.setData('fromStatus', card.dataset.status);
    });
    card.addEventListener('dragend', () => {
      setTimeout(() => {
        cardDragActive = false;
      }, 0);
    });
  });

  board.querySelectorAll('[data-drop-status]').forEach((zone) => {
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', async (e) => {
      e.preventDefault();
      const leadId = e.dataTransfer.getData('leadId');
      const newStatus = zone.dataset.dropStatus;
      const fromStatus = e.dataTransfer.getData('fromStatus');

      if (!leadId || newStatus === fromStatus) return;

      try {
        await Api.patch(`/api/leads/${leadId}/status`, { status: newStatus });
        await loadPipeline();
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      }
    });
  });
};

const bindManageHandlers = (board, columns) => {
  board.querySelectorAll('[data-col-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.colSave);
      const columnEl = btn.closest('.pipeline-column');

      try {
        await Api.patch(`/api/pipeline/stages/${id}`, {
          name: columnEl.querySelector('.pipeline-col-name')?.value.trim(),
          color: columnEl.querySelector('.pipeline-col-color')?.value,
          isWon: columnEl.querySelector('.pipeline-col-won')?.checked ?? false,
          isLost: columnEl.querySelector('.pipeline-col-lost')?.checked ?? false,
        });
        await Utils.loadPipelineStages();
        await loadPipeline();
        Utils.showAlert('pageAlert', 'Stage updated.', 'success');
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      }
    });
  });

  board.querySelectorAll('[data-col-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm('Delete this stage? You can only delete empty stages.')) return;

      try {
        await Api.delete(`/api/pipeline/stages/${btn.dataset.colDel}`);
        await Utils.loadPipelineStages();
        await loadPipeline();
        Utils.showAlert('pageAlert', 'Stage deleted.', 'success');
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      }
    });
  });

  board.querySelectorAll('[data-col-left], [data-col-right]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const direction = btn.dataset.colLeft ? -1 : 1;
      const stageId = Number(btn.dataset.colLeft || btn.dataset.colRight);
      const currentIndex = columns.findIndex((stage) => stage.id === stageId);
      const targetIndex = currentIndex + direction;

      if (targetIndex < 0 || targetIndex >= columns.length) return;

      const order = columns.map((stage) => stage.id);
      [order[currentIndex], order[targetIndex]] = [order[targetIndex], order[currentIndex]];

      try {
        await Api.patch('/api/pipeline/stages/reorder', { order });
        await loadPipeline();
      } catch (error) {
        Utils.showAlert('pageAlert', error.message);
      }
    });
  });

  board.querySelectorAll('.pipeline-col-color').forEach((input) => {
    input.addEventListener('input', (e) => {
      const column = e.target.closest('.pipeline-column');
      column?.style.setProperty('--stage-color', e.target.value);
      const header = column?.querySelector('.pipeline-column-header');
      if (header) header.style.setProperty('--stage-color', e.target.value);
    });
  });

  document.getElementById('addPipelineColumnBtn')?.addEventListener('click', addPipelineStage);
};

const addPipelineStage = async () => {
  const name = window.prompt('New stage name:');
  if (!name) return;

  const color = window.prompt('Stage color (hex):', '#2563eb') || '#2563eb';

  try {
    await Api.post('/api/pipeline/stages', { name, color });
    await Utils.loadPipelineStages();
    await loadPipeline();
    Utils.showAlert('pageAlert', 'Stage added.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
};

const updateToolbar = () => {
  const hint = document.getElementById('pipelineToolbarHint');
  const manageBtn = document.getElementById('pipelineManageBtn');
  const doneBtn = document.getElementById('pipelineManageDoneBtn');

  if (isManageMode) {
    hint.textContent = 'Edit stage names, colors, and order. Mark Won/Lost for conversion stats.';
    manageBtn?.classList.add('d-none');
    doneBtn?.classList.remove('d-none');
    document.getElementById('pipelineBoard')?.classList.add('pipeline-board--manage');
  } else {
    hint.textContent = 'All WhatsApp accounts in one pipeline — one card per phone number. Drag cards to change stage.';
    manageBtn?.classList.remove('d-none');
    doneBtn?.classList.add('d-none');
    document.getElementById('pipelineBoard')?.classList.remove('pipeline-board--manage');
  }
};

const loadPipeline = async () => {
  const board = document.getElementById('pipelineBoard');
  const preserveScroll = board?.querySelector('.pipeline-column-body') != null;
  const savedScroll = preserveScroll ? savePipelineScroll() : null;
  updateToolbar();

  const response = await Api.get('/api/pipeline');
  pipelineColumns = Utils.asArray(response.data?.columns);

  if (!pipelineColumns.length) {
    board.innerHTML = '<div class="text-center text-muted py-5">No pipeline stages configured.</div>';
    return;
  }

  const columnsHtml = pipelineColumns
    .map((column, index) => {
      const leads = Utils.asArray(column.leads);
      const color = Utils.escapeHtml(column.color || '#64748b');
      const header = isManageMode
        ? renderManageHeader(column, leads, index, pipelineColumns.length)
        : renderViewHeader(column, leads);

      return `
      <div class="pipeline-column ${isManageMode ? 'pipeline-column--manage' : ''}" data-status="${Utils.escapeHtml(column.key)}" data-stage-id="${column.id}" style="--stage-color:${color}">
        ${header}
        <div class="pipeline-column-body" data-drop-status="${Utils.escapeHtml(column.key)}">
          ${isManageMode ? '<div class="text-muted small text-center py-2 px-2">Lead cards hidden while editing stages</div>' : leads.map(renderCard).join('') || '<div class="text-muted small text-center py-3">Empty</div>'}
        </div>
      </div>
    `;
    })
    .join('');

  const addColumnHtml =
    isManageMode && currentUserRole === 'ADMIN'
      ? `
    <div class="pipeline-column pipeline-column-add">
      <button type="button" class="pipeline-add-stage-btn" id="addPipelineColumnBtn">
        <i class="bi bi-plus-lg"></i>
        <span>Add Stage</span>
      </button>
    </div>
  `
      : '';

  board.innerHTML = columnsHtml + addColumnHtml;

  if (!isManageMode) {
    bindDragDrop(board);
    bindCardClicks(board);
  } else {
    bindManageHandlers(board, pipelineColumns);
  }

  if (savedScroll) {
    requestAnimationFrame(() => restorePipelineScroll(savedScroll));
  }
};

const bindPipelineScroll = () => {
  const boardWrap = document.querySelector('.pipeline-board-wrap');
  const board = document.getElementById('pipelineBoard');

  if (boardWrap && !boardWrap.dataset.scrollBound) {
    boardWrap.dataset.scrollBound = '1';
    isolatePanelScroll(boardWrap);
  }

  if (board && !board.dataset.scrollBound) {
    board.dataset.scrollBound = '1';
    board.addEventListener(
      'wheel',
      (event) => {
        if (event.target.closest('.pipeline-column-body')) {
          event.stopPropagation();
        }
      },
      { passive: true },
    );
  }
};

const setManageMode = async (enabled) => {
  isManageMode = enabled;
  updateToolbar();
  await loadPipeline();
};

document.getElementById('pipelineManageBtn')?.addEventListener('click', () => {
  setManageMode(true).catch((error) => Utils.showAlert('pageAlert', error.message));
});

document.getElementById('pipelineManageDoneBtn')?.addEventListener('click', () => {
  setManageMode(false).catch((error) => Utils.showAlert('pageAlert', error.message));
});

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    const me = await Api.get('/api/auth/me');
    currentUserRole = me.data.user.role;

    if (currentUserRole === 'ADMIN') {
      document.getElementById('pipelineManageBtn')?.classList.remove('d-none');
    }

    await Utils.loadCurrentUser();
    await Utils.loadBusinessNameBlocklist();
    await Utils.loadPipelineStages();
    await LeadChatPanel.init({
      onStatusChange: async () => {
        await loadPipeline();
      },
      onMessagesRead: (leadId) => {
        updateLeadCardUnread(leadId, 0);
      },
    });
    await loadPipeline();
    bindPipelineScroll();

    Sse.on('message.new', (payload) => {
      LeadChatPanel.handleNewMessage(payload).catch(() => {});
    });
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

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
