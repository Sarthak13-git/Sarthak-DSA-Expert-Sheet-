import type { StoredActivity } from '../types';

export interface AuthUser {
  email: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  activity: StoredActivity;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchCurrentSession(): Promise<AuthSessionResponse | null> {
  const res = await fetch('/api/auth/me', {
    credentials: 'include',
  });
  if (res.status === 401) {
    return null;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to verify session.');
  }
  return data as AuthSessionResponse;
}

export async function loginWithCredentials(
  email: string,
  password: string
): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutSession(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function toggleQuestionDoneApi(questionId: number): Promise<StoredActivity> {
  const res = await requestJson<{ activity: StoredActivity }>('/api/activity/toggle-done', {
    method: 'POST',
    body: JSON.stringify({ questionId }),
  });
  return res.activity;
}

export async function toggleQuestionSavedApi(questionId: number): Promise<StoredActivity> {
  const res = await requestJson<{ activity: StoredActivity }>('/api/activity/toggle-saved', {
    method: 'POST',
    body: JSON.stringify({ questionId }),
  });
  return res.activity;
}

export async function resetActivityApi(): Promise<StoredActivity> {
  const res = await requestJson<{ activity: StoredActivity }>('/api/activity/reset', {
    method: 'POST',
  });
  return res.activity;
}
