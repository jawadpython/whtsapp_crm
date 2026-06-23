const loginForm = document.getElementById('loginForm');
const loginAlert = document.getElementById('loginAlert');
const loginBtn = document.getElementById('loginBtn');

const getSafeRedirect = () => {
  const params = new URLSearchParams(window.location.search);
  const redirect = params.get('redirect');

  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
    return redirect;
  }

  return '/';
};

const setLoading = (loading) => {
  const spinner = loginBtn.querySelector('.spinner-border');
  const text = loginBtn.querySelector('.btn-text');
  loginBtn.disabled = loading;
  spinner?.classList.toggle('d-none', !loading);
  if (text) text.textContent = loading ? 'Signing in...' : 'Sign In';
};

loginForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginAlert.classList.add('d-none');

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  setLoading(true);

  try {
    await Api.post('/api/auth/login', { email, password });
    window.location.href = getSafeRedirect();
  } catch (error) {
    loginAlert.textContent = error.message;
    loginAlert.classList.remove('d-none');
  } finally {
    setLoading(false);
  }
});
