/**
 * js/api.js
 * Thin fetch wrapper. All pages import this before any page-specific code.
 */

const API_BASE = 'http://localhost:5000';

const api = {
  async _req(method, path, body) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body !== undefined) opts.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  },
  get:    (path)        => api._req('GET',    path),
  post:   (path, body)  => api._req('POST',   path, body),
  put:    (path, body)  => api._req('PUT',    path, body),
  patch:  (path, body)  => api._req('PATCH',  path, body),
  del:    (path)        => api._req('DELETE', path),
};
