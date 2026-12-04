const TOKEN_KEY = 'pausa_activa_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return res.json();
  }
  return res.text() as unknown as T;
}

export function subscribeEvents(handlers: Record<string, (data: any) => void>): () => void {
  const token = getToken();
  if (!token) return () => {};
  const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);

  for (const [eventName, fn] of Object.entries(handlers)) {
    source.addEventListener(eventName, (ev: MessageEvent) => {
      try {
        fn(JSON.parse(ev.data));
      } catch {
        fn(ev.data);
      }
    });
  }

  return () => {
    source.close();
  };
}
