const userModal = document.getElementById('userModal')
  ? new bootstrap.Modal(document.getElementById('userModal'))
  : null;

const loadUsers = async () => {
  const tbody = document.getElementById('usersTableBody');
  const response = await Api.get('/api/users');
  const users = Utils.asArray(response.data);

  tbody.innerHTML = users.length
    ? users
        .map(
          (u) => `
      <tr>
        <td>${Utils.escapeHtml(u.name)}</td>
        <td>${Utils.escapeHtml(u.email)}</td>
        <td>${Utils.escapeHtml(u.role)}</td>
        <td>${u.isActive ? '<span class="text-success">Active</span>' : '<span class="text-muted">Inactive</span>'}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary" data-edit="${u.id}">Edit</button>
        </td>
      </tr>
    `,
        )
        .join('')
    : '<tr><td colspan="5" class="text-center text-muted py-4">No users</td></tr>';

  tbody.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openEdit(Number(btn.dataset.edit), users));
  });
};

const openEdit = (id, users) => {
  const u = users.find((x) => x.id === id);
  if (!u) return;
  document.getElementById('userModalTitle').textContent = 'Edit User';
  document.getElementById('userId').value = u.id;
  document.getElementById('userName').value = u.name;
  document.getElementById('userEmail').value = u.email;
  document.getElementById('userEmail').readOnly = true;
  document.getElementById('userRole').value = u.role;
  document.getElementById('userPassword').value = '';
  document.getElementById('userPassword').required = false;
  document.getElementById('pwdHint').textContent = '(leave blank to keep)';
  document.getElementById('userActive').checked = u.isActive;
  document.getElementById('userActiveWrap').classList.remove('d-none');
  userModal?.show();
};

document.getElementById('createUserBtn')?.addEventListener('click', () => {
  document.getElementById('userForm').reset();
  document.getElementById('userId').value = '';
  document.getElementById('userModalTitle').textContent = 'Add User';
  document.getElementById('userEmail').readOnly = false;
  document.getElementById('userPassword').required = true;
  document.getElementById('pwdHint').textContent = '*';
  document.getElementById('userActiveWrap').classList.add('d-none');
  userModal?.show();
});

document.getElementById('userForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('userId').value;
  const password = document.getElementById('userPassword').value;

  if (id) {
    const payload = {
      name: document.getElementById('userName').value.trim(),
      role: document.getElementById('userRole').value,
      isActive: document.getElementById('userActive').checked,
    };
    if (password) payload.password = password;
    await Api.patch(`/api/users/${id}`, payload);
  } else {
    await Api.post('/api/users', {
      name: document.getElementById('userName').value.trim(),
      email: document.getElementById('userEmail').value.trim(),
      role: document.getElementById('userRole').value,
      password,
    });
  }

  userModal?.hide();
  await loadUsers();
  Utils.showAlert('pageAlert', 'User saved.', 'success');
});

document.addEventListener('DOMContentLoaded', async () => {
  Utils.bindSidebar();
  Utils.bindLogout();

  try {
    await Utils.loadCurrentUser();
    await loadUsers();
  } catch (error) {
    Utils.showAlert('pageAlert', error.message);
  }
});
