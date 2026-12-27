const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3003';

async function authorizedRequest<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

export type Dispositivo = 'garmin' | 'whoop' | 'oura' | 'polar';

// Nombre para mostrar de cada wearable — fuente única para cualquier panel
// que necesite decir "Sincronizado con X" según el dispositivo que el
// cliente tenga conectado de verdad (antes algunos paneles asumían "Oura"
// a secas, sin mirar cuál era el conectado).
// Mismos nombres que ya usa Module10 (onboarding) para estos dispositivos —
// no "Oura"/"Polar" a secas, el nombre completo del producto.
export const DISPOSITIVO_LABELS: Record<Dispositivo, string> = {
  garmin: 'Garmin',
  whoop: 'WHOOP',
  oura: 'Oura Ring',
  polar: 'Polar Loop',
};

export type WearableEstado = {
  dispositivo: Dispositivo;
  conectado: boolean;
  conectadoEn: string | null;
  ultimaSync: string | null;
  tokenExpirado: boolean;
};

export async function getWearableEstado(clientId: string): Promise<WearableEstado[]> {
  const body = await authorizedRequest<{ success: boolean; wearables: WearableEstado[]; error?: string }>(`/api/clients/${clientId}/wearable/estado`, 'GET');
  if (!body.success) throw new Error(body.error || 'Error al obtener el estado de wearables.');
  return body.wearables;
}

// Una fila por día capturada por wearableMetricas (apps/api) — solo lectura,
// nunca se escribe desde el frontend. Los campos numéricos vienen de columnas
// `numeric` de Postgres, que node-postgres puede serializar como string; se
// tratan como `number | string | null` y se normalizan con Number(...) al consumirlos.
export type WearableMetrica = {
  id: string;
  dispositivo: string;
  fecha: string;
  fcReposo: number | null;
  hrvNocturno: number | null;
  suenoTotalMinutos: number | null;
  suenoProfundoMinutos: number | null;
  suenoRemMinutos: number | null;
  suenoLigeroMinutos: number | null;
  suenoDespiertoMinutos: number | null;
  suenoScore: number | null;
  tasaRespiratoria: number | string | null;
  temperaturaPiel: number | string | null;
  horaDormir: string | null;
  horaDespertar: string | null;
  // Ya venían en la fila real (db.select() sin allowlist de columnas en
  // obtenerMetricas) pero no estaban tipados en el frontend — usados recién
  // ahora para Evolution → Recuperación (spec 29.1).
  recoveryScore: number | null;
  readinessScore: number | null;
  pasos: number | null;
  caloriasActivas: number | null;
};

export async function getMetricas(
  clientId: string,
  dias = 7,
  dispositivo?: Dispositivo
): Promise<{ total: number; promedios: Record<string, number | null>; data: WearableMetrica[] }> {
  const qs = new URLSearchParams({ dias: String(dias), ...(dispositivo ? { dispositivo } : {}) });
  const body = await authorizedRequest<{ success: boolean; total: number; promedios: Record<string, number | null>; data: WearableMetrica[]; error?: string }>(
    `/api/clients/${clientId}/wearable/metricas?${qs.toString()}`,
    'GET'
  );
  if (!body.success) throw new Error(body.error || 'Error al obtener las métricas del wearable.');
  return { total: body.total, promedios: body.promedios, data: body.data };
}

// Autenticada a propósito (antes era un link público con el clienteId en la
// URL, sin verificar sesión — cualquiera podía enlazar su propio wearable a
// la cuenta de otra persona con solo conocer su id). El backend arma la URL
// de autorización del proveedor a partir del id ya verificado por
// ownerOrAdmin, no de un valor que mande el cliente.
export async function getWearableConnectUrl(dispositivo: Dispositivo, clientId: string): Promise<string> {
  const body = await authorizedRequest<{ success: boolean; url?: string; error?: string }>(
    `/api/clients/${clientId}/wearable/${dispositivo}/connect-url`,
    'GET'
  );
  if (!body.success || !body.url) throw new Error(body.error || 'No pudimos iniciar la conexión con el dispositivo.');
  return body.url;
}

export async function syncWearable(clientId: string, dispositivo: Dispositivo): Promise<{ success: boolean; sincronizados?: number; error?: string }> {
  return authorizedRequest(`/api/clients/${clientId}/wearable/${dispositivo}/sync`, 'POST', {});
}

export async function disconnectWearable(clientId: string, dispositivo: Dispositivo): Promise<void> {
  const body = await authorizedRequest<{ success: boolean; error?: string }>(`/api/clients/${clientId}/wearable/${dispositivo}`, 'DELETE');
  if (!body.success) throw new Error(body.error || 'Error al desconectar.');
}
