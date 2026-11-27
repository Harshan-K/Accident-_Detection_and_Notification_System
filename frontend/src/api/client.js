const API_BASE = '';

export async function api(path, opts = {}) {
  const headers = { ...opts.headers };
  if (!(opts.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(API_BASE + path, {
    credentials: 'include',
    ...opts,
    headers,
  });

  if (res.status === 401 && !path.includes('/api/login')) {
    // If not logged in, trigger custom event
    window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  }

  return res;
}

export default api;
