import type { ProjectData } from '../types';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  position: string;
  role: 'user' | 'admin';
}

export interface OwnedProjectData extends ProjectData {
  ownerId?: string;
  ownerName?: string;
}

const TOKEN_KEY = 'construction_auth_token_v1';

export function getStoredToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token: string) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function apiLogin(username: string, password: string) {
  const res = await request<{ token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function apiRegister(params: {
  username: string;
  password: string;
  fullName: string;
  position: string;
}) {
  const res = await request<{ token: string; user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  setStoredToken(res.token);
  return res.user;
}

export async function apiGetMe(): Promise<AuthUser | null> {
  if (!getStoredToken()) return null;
  try {
    const res = await request<{ user: AuthUser }>('/api/auth/me');
    return res.user;
  } catch {
    setStoredToken('');
    return null;
  }
}

export async function apiLogout() {
  try {
    await request('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  setStoredToken('');
}

export async function apiGetProjects(scope: 'mine' | 'all' = 'mine'): Promise<OwnedProjectData[]> {
  const res = await request<{ projects: OwnedProjectData[] }>(
    `/api/projects${scope === 'all' ? '?scope=all' : ''}`
  );
  return res.projects || [];
}

export async function apiSaveProject(project: OwnedProjectData): Promise<void> {
  await request(`/api/projects/${encodeURIComponent(project.id)}`, {
    method: 'PUT',
    body: JSON.stringify(project),
  });
}

export async function apiDeleteProject(projectId: string): Promise<void> {
  await request(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
}
