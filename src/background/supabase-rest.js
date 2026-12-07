// Client tối giản cho Supabase (Auth + PostgREST) bằng fetch.
// Không dùng @supabase/supabase-js vì extension không có bước build và MV3 không cho nạp code từ CDN.
// Anon key là khóa công khai; quyền thật do Row Level Security trên database quyết định.

import { VocaError, ERR } from '../shared/errors.js';

/**
 * @param {{ url: string, anonKey: string, fetchImpl?: typeof fetch }} cfg
 */
export function createSupabaseClient({ url, anonKey, fetchImpl = fetch }) {
  const base = url.replace(/\/+$/, '');

  async function call(path, { method = 'GET', token, body, headers = {} } = {}) {
    let res;
    try {
      res = await fetchImpl(`${base}${path}`, {
        method,
        headers: {
          apikey: anonKey,
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new VocaError(ERR.NETWORK);
    }
    const text = await res.text();
    const json = text ? safeJson(text) : null;
    if (!res.ok) {
      const isAuth = res.status === 401 || (path.startsWith('/auth/') && res.status === 400);
      throw new VocaError(
        isAuth ? ERR.SYNC_AUTH : ERR.SYNC_FAILED,
        `${res.status} ${json?.message ?? json?.msg ?? ''}`,
      );
    }
    return json;
  }

  return {
    /** Đăng nhập email + mật khẩu. */
    signIn(email, password) {
      return call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }).then(toSession);
    },
    /** Lấy access token mới từ refresh token. */
    refresh(refreshToken) {
      return call('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: refreshToken },
      }).then(toSession);
    },
    /** GET /rest/v1/<table>?<query> */
    select(table, query, token) {
      return call(`/rest/v1/${table}?${query}`, { token });
    },
    /** Upsert nhiều dòng; xung đột theo `onConflict`. Mọi dòng phải có cùng các cột. */
    upsert(table, rows, onConflict, token) {
      if (!rows.length) return Promise.resolve(null);
      return call(`/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
        method: 'POST',
        token,
        body: rows,
        headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      });
    },
  };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toSession(json) {
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: json.expires_at ?? Math.floor(Date.now() / 1000) + (json.expires_in ?? 3600),
    userId: json.user?.id ?? null,
    email: json.user?.email ?? null,
  };
}
