/**
 * LiveU Central API example using TypeScript + ts-node
 * ----------------------------------------------------
 * What you get:
 *  - Clean login flow (SSO token -> bearer token)
 *  - Strongly-typed helpers where useful and robust fetch wrapper
 *  - Debug logging with automatic redaction of secrets
 *  - Utilities to create an RTMP destination and set a unit's zone
 *
 * Quick start (one-time):
 *   npm init -y
 *   npm i -D typescript ts-node @types/node
 *   npx tsc --init --target ES2022 --module ESNext --moduleResolution node --esModuleInterop --skipLibCheck true
 *
 * Put a .env in the project root with:
 *   API_USERNAME=...
 *   API_PASSWORD=...
 *   API_KEY=...
 *   APP_ID=...
 *   LOOK_FOR_UNIT=Stream_Tools_Demo
 *   NEW_ZONE_ALIAS=UK_London
 *   DEBUG_REQUESTS=1
 *   DEBUG_SHOW_SECRETS=0
 *
 * Run:
 *   npx ts-node luctest2.ts
 */

import 'dotenv/config';

// If your Node is < 18, you may need:  npm i node-fetch  and:  import fetch from 'node-fetch';
// Node 18+ has global fetch.

type Json = Record<string, unknown> | Array<unknown> | string | number | boolean | null;

interface TokenResponse {
  access_token?: string;
  token_type?: string;
  [k: string]: unknown;
}

interface InventorySummary {
  dbId: number;
  [k: string]: unknown;
}

interface UnitSummary {
  uid: string;
  alias?: string;
  [k: string]: unknown;
}

interface UnitStatus {
  availability?: 'online' | 'offline' | string;
  applications?: {
    video?: { state?: string; [k: string]: unknown };
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

const DEBUG_REQUESTS = process.env.DEBUG_REQUESTS === '1';
const DEBUG_SHOW_SECRETS = process.env.DEBUG_SHOW_SECRETS === '1';

const redact = (v?: string | null) => {
  if (!v) return v;
  if (DEBUG_SHOW_SECRETS) return v;
  return v.length <= 8 ? '••••' : `${v.slice(0, 4)}…${v.slice(-4)}`;
};

const redactHeaders = (h: Record<string, string>) => {
  const secretKeys = ['authorization', 'x-api-key', 'proxy-authorization'];
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) {
    if (secretKeys.includes(k.toLowerCase())) out[k] = redact(v);
    else out[k] = v;
  }
  return out;
};

async function makeRequest<T = any>(
  url: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  headers: Record<string, string>,
  body?: Json
): Promise<T> {
  const reqInit: RequestInit = {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };

  if (DEBUG_REQUESTS) {
    // Print a safe copy of headers
    const safeHeaders = redactHeaders(headers);
    // eslint-disable-next-line no-console
    console.log(`\n▶ Request ${method} ${url}`);
    // eslint-disable-next-line no-console
    console.log('  Headers:', safeHeaders);
    if (body !== undefined) {
      // eslint-disable-next-line no-console
      console.log('  Body:', JSON.stringify(body, null, 2));
    }
  }

  const res = await fetch(url, reqInit);

  if (DEBUG_REQUESTS) {
    const plainHeaders = Object.fromEntries(res.headers.entries());
    // eslint-disable-next-line no-console
    console.log(`◀ Response ${res.status} ${res.statusText}`);
    // eslint-disable-next-line no-console
    console.log('  Headers:', plainHeaders);
  }

  if (!res.ok) {
    // Try to read error body for better diagnostics
    let errText = '';
    try { errText = await res.text(); } catch {}
    throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}\n${errText}`);
  }

  // Handle empty body
  const contentLength = res.headers.get('content-length');
  if (res.status === 204 || contentLength === '0') return undefined as unknown as T;

  const ctype = res.headers.get('content-type') || '';
  if (ctype.includes('application/json')) {
    return (await res.json()) as T;
  }
  // Fallback: text
  return (await res.text()) as unknown as T;
}

function basicAuth(username?: string, password?: string) {
  if (!username || !password) throw new Error('Missing API_USERNAME or API_PASSWORD');
  const token = Buffer.from(`${username}:${password}`).toString('base64');
  return `Basic ${token}`;
}

async function getBearerToken(): Promise<string> {
  const url = 'https://lu-central-api.liveu.tv/auth/login/token_grant';

  const firstHeaders = {
    'Content-Type': 'application/json',
    'X-API-Key': process.env.API_KEY ?? '',
    Authorization: basicAuth(process.env.API_USERNAME, process.env.API_PASSWORD),
  };
  const firstBody = { token_type: 'sso' } as const;
  const first = await makeRequest<TokenResponse>(url, 'POST', firstHeaders, firstBody);
  const sso = first.access_token;
  if (!sso) throw new Error('SSO token not found in first response');

  const secondHeaders = {
    'Content-Type': 'application/json',
    'X-API-Key': process.env.API_KEY ?? '',
    Authorization: `luc-sso ${sso}`,
  };
  const second = await makeRequest<TokenResponse>(url, 'POST', secondHeaders);
  const bearer = second.access_token;
  if (!bearer) throw new Error('Bearer token not found in second response');

  return bearer;
}

async function listInventories(apiUrl: string, authHeaders: Record<string, string>) {
  return makeRequest<InventorySummary[]>(`${apiUrl}/inventories`, 'GET', authHeaders);
}

async function listUnits(apiUrl: string, inventoryDbId: number, authHeaders: Record<string, string>) {
  const url = `${apiUrl}/inventories/${inventoryDbId}/units?offset=0&limit=1000`;
  return makeRequest<UnitSummary[]>(url, 'GET', authHeaders);
}

async function getUnitStatus(apiUrl: string, uid: string, authHeaders: Record<string, string>) {
  const url = `${apiUrl}/units/${uid}/status`;
  return makeRequest<UnitStatus>(url, 'GET', authHeaders);
}

async function makeRtmpDestination(
  apiUrl: string,
  inventoryDbId: number,
  headers: Record<string, string>,
  destName: string,
  streamProfile: string,
  streamKey: string,
  ingressUrl: string
) {
  const url = `${apiUrl}/destinations`;
  const body = {
    name: destName,
    inventoryId: inventoryDbId,
    type: 'stream',
    streamingProvider: 'Generic',
    externalId: destName,
    streamingDestinationOverrides: [
      { 
        streamingProfile: streamProfile,
        streamId: streamKey
       },
    ],
    streamingIngest: { primaryUrl: ingressUrl },
  };
  return makeRequest<any>(url, 'POST', headers, body);
}

async function makeSrtDestination(
  apiUrl: string,
  inventoryDbId: number,
  headers: Record<string, string>,
  destName: string,
  streamProfile: string,
  streamKey: string,
  ingressUrl: string
) {
  const url = `${apiUrl}/destinations`;
  const body = {
    name: destName,
    inventoryId: inventoryDbId,
    type: 'stream',
    streamingProvider: 'SRT-OUT-Caller-Solo',
    externalId: destName,
    streamingDestinationOverrides: [
      { 
        streamingProfile: streamProfile,
        streamId: streamKey,
        audioBitrateOverride: 128000,
        minBitrateOverride: 3000,
        maxBitrateOverride: 8000,
       },
    ],
    streamingIngest: { 
        primaryUrl: ingressUrl,
        streamingSrt: {mode: "caller", latency: 200, passphrase: ""}
 },
  };
  return makeRequest<any>(url, 'POST', headers, body);
}


async function setUnitDestination(apiUrl: string, uid: string, headers: Record<string, string>, destinationId: number) {
  const url = `${apiUrl}/units/${uid}/destinations/selected`;
  const body = { solo: { destination: destinationId } };
  // PUT returns 204/empty
  await makeRequest<void>(url, 'PUT', headers, body);
}

async function listSelectableZones(apiUrl: string, uid: string, headers: Record<string, string>) {
  const url = `${apiUrl}/units/${uid}/selectableChannelsLight`;
  return makeRequest<any>(url, 'GET', headers);
}

async function setZone(apiUrl: string, uid: string, headers: Record<string, string>, alias: string) {
  const url = `${apiUrl}/units/${uid}/channels/selected`;
  const body = { alias };
  // Some endpoints return content, some do not; we log if present.
  return makeRequest<any>(url, 'PUT', headers, body);
}

async function main() {
  const bearer = await getBearerToken();

  const apiUrl = 'https://lu-central-api.liveu.tv/rest-v2/v2';
  const authHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${bearer}`,
    'X-API-Key': process.env.API_KEY ?? '',
    'Application-id': process.env.APP_ID ?? '',
  };

  const inventories = await listInventories(apiUrl, authHeaders);
  if (!inventories?.length) throw new Error('No inventories returned for this user');
  const inventoryDbId = inventories[0].dbId;

  const units = await listUnits(apiUrl, inventoryDbId, authHeaders);
  const lookForUnit = process.env.LOOK_FOR_UNIT || 'Stream_Tools_Demo';
  const unit = units.find(u => u.alias === lookForUnit);
  if (!unit) {
    console.log(`No unit found with alias ${lookForUnit}. Available aliases:`, units.map(u => u.alias).filter(Boolean));
    return;
  }

  const status = await getUnitStatus(apiUrl, unit.uid, authHeaders);
  console.log(`\nUnit ${lookForUnit} availability: ${status.availability}`);
  if (status.availability === 'online') {
    const videoState = status.applications?.video?.state;
    if (videoState) console.log(`Video application state: ${videoState}`);
    else console.log('Unit online but idle.');

    // === Demo toggles ===
    const MAKE_NEW_DEST = true; // set true to create + select a new RTMP destination
    const SELECT_NEW_ZONE = false; // set true to choose a new zone

    if (MAKE_NEW_DEST) {
    //   const uniqueSuffix = new Date().toISOString().replace(/[:.]/g, '-');
    //   const destName = `API Example ${uniqueSuffix}`; // ensure uniqueness
    //   const dest = await makeRtmpDestination(
    //     apiUrl,
    //     inventoryDbId,
    //     authHeaders,
    //     destName,
    //     '1920 x 1080 Widescreen (16:9) 30 fps',
    //     'apiexample',
    //     'rtmp://tomcat.zivy.us/live'
    //   );
    //   const newDestId = dest?.id as number | undefined;
    //   if (!newDestId) throw new Error('No Destination ID returned from create destination');
    //   await setUnitDestination(apiUrl, unit.uid, authHeaders, newDestId);
    //   console.log(`Destination set to ${newDestId}`);
    // }
      const uniqueSuffix = new Date().toISOString().replace(/[:.]/g, '-');
      const destName = `API Example ${uniqueSuffix}`; // ensure uniqueness
      const dest = await makeSrtDestination(
        apiUrl,
        inventoryDbId,
        authHeaders,
        destName,
        'SRT-Out solo h265 1080p25/30',
        'eu-irl/liveu_78670_A39t9A',
        'srt://eu-irl.studio.liveu.tv:8080'
      );
      const newDestId = dest?.id as number | undefined;
      if (!newDestId) throw new Error('No Destination ID returned from create destination');
      await setUnitDestination(apiUrl, unit.uid, authHeaders, newDestId);
      console.log(`Destination set to ${newDestId}`);
    }

    if (SELECT_NEW_ZONE) {
      const zones = await listSelectableZones(apiUrl, unit.uid, authHeaders);
      console.log('Selectable zones (light):', zones);
      const newZone = process.env.NEW_ZONE_ALIAS || 'UK_London';
      const zoneResult = await setZone(apiUrl, unit.uid, authHeaders, newZone);
      console.log('Set zone result:', zoneResult ?? '(no body)');
    }
  } else {
    console.log('Unit offline.');
  }
}

main().catch(err => {
  console.error('\nFatal error:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
