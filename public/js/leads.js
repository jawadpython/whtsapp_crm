let currentPage = 1;
let searchTimer = null;
let users = [];
const leadModal = document.getElementById('leadModal')
  ? new bootstrap.Modal(document.getElementById('leadModal'))
  : null;

const getFilters = () => ({
  q: document.getElementById('searchInput')?.value.trim() || undefined,
  status: document.getElementById('statusFilter')?.value || undefined,
  source: document.getElementById('sourceFilter')?.value || undefined,
  page: currentPage,
  limit: 20,
  sort: 'last_message_at:desc',
});

const buildQuery = (filters) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, value);
  });
  return params.toString();
};

const loadLeads = async () => {
  const tbody = document.getElementById('leadsTableBody');
  tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">Loading...</td></tr>';

  const response = await Api.get(`/api/leads?${buildQuery(getFilters())}`);
  const leads = Utils.asArray(response.data);

  tbody.innerHTML = leads.length
    ? leads
        .map(
          (lead) => `
      <tr>
        <td>
          <div class="fw-semibold">${Utils.escapeHtml(lead.name || '—')}</div>
          <div class="small text-muted">${Utils.escapeHtml(lead.company || '')}</div>
        </td>
        <td>${Utils.escapeHtml(lead.phone)}</td>
        <td>${Utils.statusBadge(lead.status)}</td>
        <td>${Utils.escapeHtml(lead.assignedTo?.name || '—')}</td>
        <td><span class="text-capitalize">${Utils.escapeHtml(lead.source)}</span></td>
        <td>${lead._count?.messages ?? 0}</td>
        <td>${Utils.formatRelative(lead.lastMessageAt || lead.createdAt)}</td>
        <td class="text-end">
          <a class="btn btn-sm btn-outline-primary" href="/leads/${lead.id}">View</a>
        </td>
      </tr>
    `,
        )
        .join('')
    : '<tr><td colspan="8" class="text-center text-muted py-4">No leads found</td></tr>';

  Utils.renderPagination('leadsPagination', response.meta, (page) => {
    currentPage = page;
    loadLeads().catch((error) => Utils.showAlert('pageAlert', error.message));
  });
};

document.getElementById('createLeadBtn')?.addEventListener('click', () => {
  document.getElementById('leadForm').reset();
  document.getElementById('leadModalTitle').textContent = 'New Lead';
  leadModal?.show();
});

document.getElementById('leadForm')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    phone: document.getElementById('leadPhone').value.trim(),
    name: document.getElementById('leadName').value.trim() || null,
    email: document.getElementById('leadEmail').value.trim() || null,
    company: document.getElementById('leadCompany').value.trim() || null,
    source: 'manual',
  };

  try {
    await Api.post('/api/leads', payload);
    leadModal?.hide();
    currentPage = 1;
    await loadLeads();
    Utils.showAlert('pageAlert', 'Lead created successfully.', 'success');
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});

['searchInput', 'statusFilter', 'sourceFilter'].forEach((id) => {
  const element = document.getElementById(id);
  if (!element) return;

  element.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentPage = 1;
      loadLeads().catch((error) => Utils.showAlert('pageAlert', error.message));
    }, 300);
  });

  element.addEventListener('change', () => {
    currentPage = 1;
    loadLeads().catch((error) => Utils.showAlert('pageAlert', error.message));
  });
});

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    await Utils.loadCurrentUser();
    Utils.populateStatusSelect(document.getElementById('statusFilter'), { includeAll: true });
    const usersRes = await Api.get('/api/users');
    users = Utils.asArray(usersRes.data);
    await loadLeads();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
