async function request(path, opts = {}) {
  const res = await fetch(path, { credentials: 'same-origin', ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'request_failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function mediaUrl(path) {
  return '/api/media/' + path.split('/').map(encodeURIComponent).join('/');
}

const json = (body) => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  me: () => request('/api/me'),
  guest: () => request('/api/guest', { method: 'POST' }),
  login: (username, password) =>
    request('/api/login', { method: 'POST', ...json({ username, password }) }),
  logout: () => request('/api/logout', { method: 'POST' }),
  library: (path = '', includeHidden = false) =>
    request(
      `/api/library?path=${encodeURIComponent(path)}${includeHidden ? '&include_hidden=true' : ''}`
    ),
  users: () => request('/api/users'),
  createUser: (user) => request('/api/users', { method: 'POST', ...json(user) }),
  updateUser: (id, patch) => request(`/api/users/${id}`, { method: 'PATCH', ...json(patch) }),
  deleteUser: (id) => request(`/api/users/${id}`, { method: 'DELETE' }),
  rename: (body) => request('/api/rename', { method: 'PATCH', ...json(body) }),
  visibility: (body) => request('/api/visibility', { method: 'PATCH', ...json(body) }),
  rescan: () => request('/api/rescan', { method: 'POST' }),
  activity: () => request('/api/activity'),
  metadataFields: () => request('/api/metadata-fields'),
  search: (params = {}) => {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value != null) qs.set(key, value);
    }
    return request(`/api/search?${qs.toString()}`);
  },
  searchFacets: () => request('/api/search/facets'),
  bookById: (id) => request(`/api/books/${id}`),
  comments: (id) => request(`/api/books/${id}/comments`),
  addComment: (id, body, parentId) =>
    request(`/api/books/${id}/comments`, { method: 'POST', ...json({ body, parentId }) }),
  deleteComment: (id) => request(`/api/comments/${id}`, { method: 'DELETE' }),
  relatedBooks: (id) => request(`/api/books/${id}/related`),
  rateBook: (id, rating) =>
    request(`/api/books/${id}/rating`, { method: 'PUT', ...json({ rating }) }),
  uploadCover: (kind, path, file) => {
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('path', path);
    fd.append('file', file);
    return request('/api/covers', { method: 'POST', body: fd });
  },
};
