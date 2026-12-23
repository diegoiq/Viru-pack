import type { AppUser, Role, SystemHealthReport } from '../types/domain';

export interface PublicAuthInfo {
  companyName: string;
  location: string;
  linkedUser: { id: string; name: string; role: Role } | null;
}

export interface AuthResponse {
  ok: boolean;
  user?: AppUser;
  error?: string;
  retryAfterSeconds?: number;
}

export async function fetchPublicAuthInfo(
  userId?: string | null
): Promise<PublicAuthInfo | null> {
  try {
    const qs = userId ? `?user=${encodeURIComponent(userId)}&t=${Date.now()}` : `?t=${Date.now()}`;
    const res = await fetch(`/api/auth/public-info${qs}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicAuthInfo;
  } catch {
    return null;
  }
}

export async function fetchCurrentSession(): Promise<AppUser | null> {
  try {
    const res = await fetch(`/api/auth/me?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { authenticated?: boolean; user?: AppUser };
    return data.authenticated && data.user ? data.user : null;
  } catch {
    return null;
  }
}

export async function loginWithPin(
  pin: string,
  userId?: string | null
): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ pin, ...(userId ? { userId } : {}) }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: AppUser;
      error?: string;
      retryAfterSeconds?: number;
    };
    if (!res.ok || !data.ok || !data.user) {
      return {
        ok: false,
        error: data.error || 'PIN incorrecto.',
        retryAfterSeconds: data.retryAfterSeconds,
      };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor de acceso.' };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'ngrok-skip-browser-warning': '1' },
    });
  } catch {
    // ignore logout network errors
  }
}

export async function recoverManagerPin(
  recoveryCode: string,
  newPin: string
): Promise<{ ok: boolean; remainingCodes?: number; error?: string }> {
  try {
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ recoveryCode, newPin }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      remainingCodes?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'No se pudo recuperar el PIN.' };
    }
    return { ok: true, remainingCodes: data.remainingCodes };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor de autenticación.' };
  }
}

export async function generateRecoveryCodes(): Promise<{
  ok: boolean;
  codes?: string[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/auth/recovery-codes', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      codes?: string[];
      error?: string;
    };
    if (!res.ok || !data.ok || !data.codes) {
      return { ok: false, error: data.error || 'Error al generar códigos.' };
    }
    return { ok: true, codes: data.codes };
  } catch {
    return { ok: false, error: 'Error de conexión con el servidor.' };
  }
}

export async function fetchRecoveryCodesStatus(): Promise<{
  total: number;
  remaining: number;
} | null> {
  try {
    const res = await fetch(`/api/auth/recovery-codes/status?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) return null;
    return (await res.json()) as { total: number; remaining: number };
  } catch {
    return null;
  }
}

export async function createServerUser(
  name: string,
  role: Role,
  pin: string
): Promise<{ ok: boolean; user?: AppUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/users', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ name, role, pin }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: AppUser;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'No se pudo crear el usuario.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function changeServerUserPin(
  userId: string,
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/users/pin', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ userId, newPin }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'No se pudo cambiar el PIN.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function deleteServerUser(
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/users/remove', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ userId }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'No se pudo eliminar el usuario.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function switchServerProfile(userId: string): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/switch-profile', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ userId }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: AppUser;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'No se pudo cambiar de perfil.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function toggleServerUserActive(
  userId: string,
  active: boolean
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/users/toggle', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ userId, active }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'No se pudo actualizar el estado del usuario.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function fetchSystemHealth(): Promise<SystemHealthReport | null> {
  try {
    const res = await fetch(`/api/system/health?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as SystemHealthReport;
  } catch {
    return null;
  }
}
