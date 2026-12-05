import { cookies } from 'next/headers';

export type Flash = { id: string; type: 'ok' | 'error'; message: string };

export async function getFlash(): Promise<Flash | null> {
  const raw = (await cookies()).get('rm_flash')?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Flash>;
    if (!parsed.id || !parsed.message || (parsed.type !== 'ok' && parsed.type !== 'error')) {
      return null;
    }
    return { id: parsed.id, type: parsed.type, message: parsed.message };
  } catch {
    return null;
  }
}
