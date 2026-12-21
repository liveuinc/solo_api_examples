/**
 * LiveU Solo API example using TypeScript + ts-node
 * ----------------------------------------------------
 * See README.md in this directory for setup and run instructions.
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

interface UnitLinkSub {
  id?: string;
  name?: string;
  port?: string;
  technology?: string;
  activeSim?: string;
  enabled?: boolean;
  connected?: boolean;
  downSignalQuality?: number;
  upSignalQuality?: number;
  downlinkKbps?: number;
  uplinkKbps?: number;
  currentlyRoaming?: boolean;
  [k: string]: unknown;
}

interface UnitStatusFullJson {
  availability?: string;
  applications?: {
    video?: { state?: string; uploadKbps?: number; [k: string]: unknown };
    [k: string]: unknown;
  };
  totalUplinkKbps?: number;
  totalDownlinkKbps?: number;
  links?: UnitLinkSub[];
  [k: string]: unknown;
}

interface SelectableChannel {
  alias: string;
  type: 'destination' | 'virtual' | string;
  [k: string]: unknown;
}

interface DestinationSummary {
  id?: number | string;
  dbId?: number | string;
  name?: string;
  type?: string;
  streamingProvider?: string;
  externalId?: string;
  [k: string]: unknown;
}

interface StreamProvider {
  dbId?: number;
  name?: string;
  domain?: string;
  [k: string]: unknown;
}

type Command =
  | 'ListUnits'
  | 'ListProviders'
  | 'ListProviderProfiles'
  | 'ListZones'
  | 'ListDestinations'
  | 'DestinationDetail'
  | 'UnitStatus'
  | 'UnitStatusFull'
  | 'SignalQuality'
  | 'Bandwidth'
  | 'UnitConfiguration'
  | 'ModemInterface'
  | 'EthInterface'
  | 'WlanInterface'
  | 'WlanNetworks'
  | 'WlanScan'
  | 'BwLimit'
  | 'CellularBwLimit'
  | 'TotalBwLimit'
  | 'SetDestination'
  | 'StartStream'
  | 'StopStream'
  | 'MakeNewDest'
  | 'SelectZone';
type DestinationType = 'rtmp' | 'srt';
type AuthMethod = 'password' | 'key';

interface ApiContext {
  apiUrl: string;
  coreWebUrl: string;
  authHeaders: Record<string, string>;
  inventoryDbId: number;
}

class UsageError extends Error {}

const DEBUG_REQUESTS = process.env.DEBUG_REQUESTS === '1';
const DEBUG_SHOW_SECRETS = process.env.DEBUG_SHOW_SECRETS === '1';

// Override in .env (CENTRAL_API_BASE_URL) to point at a non-production environment, e.g. staging.
const CENTRAL_API_BASE_URL = process.env.CENTRAL_API_BASE_URL || 'https://lu-central-api.liveu.tv';

// The path segment after the FQDN for the main REST API (API gateway routing can differ
// per environment). Override in .env (CENTRAL_API_APP_PATH) if your environment needs a
// different path, e.g. /luc/luc-core-web/rest/v2.
const CENTRAL_API_APP_PATH = process.env.CENTRAL_API_APP_PATH || '/rest-v2/v2';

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
  const url = `${CENTRAL_API_BASE_URL}/auth/login/token_grant`;

  const firstHeaders = {
    'Content-Type': 'application/json',
    'X-API-Key': process.env.GATEWAY_KEY ?? '',
    Authorization: basicAuth(process.env.API_USERNAME, process.env.API_PASSWORD),
  };
  const firstBody = { token_type: 'sso' } as const;
  const first = await makeRequest<TokenResponse>(url, 'POST', firstHeaders, firstBody);
  const sso = first.access_token;
  if (!sso) throw new Error('SSO token not found in first response');

  const secondHeaders = {
    'Content-Type': 'application/json',
    'X-API-Key': process.env.GATEWAY_KEY ?? '',
    Authorization: `luc-sso ${sso}`,
  };
  const second = await makeRequest<TokenResponse>(url, 'POST', secondHeaders);
  const bearer = second.access_token;
  if (!bearer) throw new Error('Bearer token not found in second response');

  return bearer;
}

function keyAuthHeaders(): Record<string, string> {
  const key = process.env.CENTRAL_API_KEY;
  const secret = process.env.CENTRAL_API_SECRET;
  if (!key || !secret) throw new Error('Missing CENTRAL_API_KEY or CENTRAL_API_SECRET');
  return {
    'Content-Type': 'application/json',
    Authorization: `luc-api-key ${key}:${secret}`,
    'X-API-Key': process.env.GATEWAY_KEY ?? '',
    'Application-id': process.env.APP_ID ?? '',
  };
}

async function listInventories(apiUrl: string, authHeaders: Record<string, string>) {
  return makeRequest<InventorySummary[]>(`${apiUrl}/inventories`, 'GET', authHeaders);
}

async function listUnits(apiUrl: string, inventoryDbId: number, authHeaders: Record<string, string>) {
  const url = `${apiUrl}/inventories/${inventoryDbId}/units?offset=0&limit=1000`;
  return makeRequest<UnitSummary[]>(url, 'GET', authHeaders);
}

async function listInventoryDestinations(apiUrl: string, inventoryDbId: number, authHeaders: Record<string, string>) {
  return makeRequest<DestinationSummary[]>(`${apiUrl}/inventories/${inventoryDbId}/destinations`, 'GET', authHeaders);
}

async function listStreamProviders(apiUrl: string, authHeaders: Record<string, string>) {
  const url = `${apiUrl}/streamProviders?offset=0&limit=500&searchKey=domain&searchValue=solo`;
  return makeRequest<StreamProvider[]>(url, 'GET', authHeaders);
}

async function listStreamProviderProfiles(apiUrl: string, providerId: string, authHeaders: Record<string, string>) {
  return makeRequest<Json>(`${apiUrl}/streamProviders/${providerId}/streamMediaProfiles`, 'GET', authHeaders);
}

async function getUnitStatus(apiUrl: string, uid: string, authHeaders: Record<string, string>) {
  const url = `${apiUrl}/units/${uid}/status`;
  return makeRequest<UnitStatus>(url, 'GET', authHeaders);
}

async function getUnitJson(apiUrl: string, uid: string, path: string, authHeaders: Record<string, string>) {
  return makeRequest<Json>(`${apiUrl}/units/${uid}${path}`, 'GET', authHeaders);
}

async function getUnitStatusFull(apiUrl: string, uid: string, authHeaders: Record<string, string>) {
  const url = `${apiUrl}/units/${uid}/status/full`;
  return makeRequest<UnitStatusFullJson>(url, 'GET', authHeaders);
}

async function postUnitJson(apiUrl: string, uid: string, path: string, authHeaders: Record<string, string>) {
  return makeRequest<Json>(`${apiUrl}/units/${uid}${path}`, 'POST', authHeaders);
}

async function makeStreamDestination(
  apiUrl: string,
  inventoryDbId: number,
  headers: Record<string, string>,
  destName: string,
  providerName: string,
  streamProfile: string,
  streamKey: string,
  ingressUrl: string,
  destinationType: DestinationType
) {
  const url = `${apiUrl}/destinations`;
  const body = {
    name: destName,
    inventoryId: inventoryDbId,
    type: 'stream',
    streamingProvider: providerName,
    externalId: destName,
    streamingDestinationOverrides: [
      {
        streamingProfile: streamProfile,
        streamId: streamKey,
      },
    ],
    streamingIngest: destinationType === 'srt'
      ? {
        primaryUrl: ingressUrl,
        streamingSrt: { mode: 'caller', latency: 200, passphrase: '' },
      }
      : { primaryUrl: ingressUrl },
  };
  return makeRequest<any>(url, 'POST', headers, body);
}


async function setUnitDestination(apiUrl: string, uid: string, headers: Record<string, string>, destinationId: number) {
  const url = `${apiUrl}/units/${uid}/destinations/selected`;
  const body = { solo: { destination: destinationId } };
  // PUT returns 204/empty
  await makeRequest<void>(url, 'PUT', headers, body);
}

async function startUnitStream(apiUrl: string, uid: string, headers: Record<string, string>) {
  await makeRequest<void>(`${apiUrl}/units/${uid}/stream`, 'POST', headers);
}

async function stopUnitStream(apiUrl: string, uid: string, headers: Record<string, string>) {
  await makeRequest<void>(`${apiUrl}/units/${uid}/stream`, 'DELETE', headers);
}

async function listSelectableZones(apiUrl: string, uid: string, headers: Record<string, string>) {
  const url = `${apiUrl}/units/${uid}/selectableChannelsLight`;
  return makeRequest<SelectableChannel[]>(url, 'GET', headers);
}

async function getDestinationDetail(coreWebUrl: string, inventoryDbId: number, destinationId: string, headers: Record<string, string>) {
  const url = `${coreWebUrl}/inventories/${inventoryDbId}/destinations/${destinationId}`;
  return makeRequest<Json>(url, 'GET', headers);
}

async function setZone(apiUrl: string, uid: string, headers: Record<string, string>, alias: string) {
  const url = `${apiUrl}/units/${uid}/channels/selected`;
  const body = { alias };
  // Some endpoints return content, some do not; we log if present.
  return makeRequest<any>(url, 'PUT', headers, body);
}

function usage() {
  console.log(`
Usage:
  npm start -- <command> [options]

Commands:
  ListUnits
  ListProviders
  ListProviderProfiles (--provider-id <id> | --provider-name <name>)
  ListZones   [--unit <alias>]
  ListDestinations
  DestinationDetail --destination-id <id>
  UnitStatus        (--unit <alias> | --unit-id <boss id>)
  UnitStatusFull    (--unit <alias> | --unit-id <boss id>)
  SignalQuality     (--unit <alias> | --unit-id <boss id>)
  Bandwidth         (--unit <alias> | --unit-id <boss id>)
  UnitConfiguration (--unit <alias> | --unit-id <boss id>)
  ModemInterface    (--unit <alias> | --unit-id <boss id>) [--port <port>]
  EthInterface      (--unit <alias> | --unit-id <boss id>) [--port <port>]
  WlanInterface     (--unit <alias> | --unit-id <boss id>) [--port <port>]
  WlanNetworks      (--unit <alias> | --unit-id <boss id>) [--port <port>]
  WlanScan          (--unit <alias> | --unit-id <boss id>) [--port <port>]
  BwLimit           (--unit <alias> | --unit-id <boss id>)
  CellularBwLimit   (--unit <alias> | --unit-id <boss id>)
  TotalBwLimit      (--unit <alias> | --unit-id <boss id>)
  SetDestination (--unit <alias> | --unit-id <boss id>) --destination-id <id>
  StartStream (--unit <alias> | --unit-id <boss id>)
  StopStream  (--unit <alias> | --unit-id <boss id>)
  MakeNewDest --unit <alias> --provider-name <name> --profile <profile> --stream-key <key> --ingress-url <url> [--type <rtmp|srt>] [--name <name>]
  SelectZone  [--unit <alias>] --zone <alias>

Options:
  --unit         Unit alias. Defaults to LOOK_FOR_UNIT from .env where supported.
  --unit-id      Unit BOSS ID from ListUnits.
  --provider-id  Provider ID from ListProviders.
  --provider-name Provider name from ListProviders.
  --destination-id Destination ID from ListDestinations.
  --port         Interface port. Defaults to 0 for interface commands.
  --zone         Zone alias. Defaults to NEW_ZONE_ALIAS from .env for SelectZone.
  --type         Destination type for MakeNewDest. Defaults to srt.
  --name         Destination name. Defaults to "API Example <timestamp>".
  --profile      Streaming profile name.
  --stream-key   Stream key or stream ID.
  --ingress-url  RTMP or SRT ingest URL.
  --auth-method  Authentication method: "password" (default) or "key". Defaults to AUTH_METHOD from .env if set.
                 password: uses API_USERNAME/API_PASSWORD to fetch a bearer token.
                 key: uses CENTRAL_API_KEY/CENTRAL_API_SECRET directly in every request, no token exchange.
`);
}

function parseArgs(argv: string[]) {
  const commandMap: Record<string, Command> = {
    listunits: 'ListUnits',
    listproviders: 'ListProviders',
    listproviderprofiles: 'ListProviderProfiles',
    listzones: 'ListZones',
    listdestinations: 'ListDestinations',
    destinationdetail: 'DestinationDetail',
    unitstatus: 'UnitStatus',
    unitstatusfull: 'UnitStatusFull',
    signalquality: 'SignalQuality',
    bandwidth: 'Bandwidth',
    unitconfiguration: 'UnitConfiguration',
    modeminterface: 'ModemInterface',
    ethinterface: 'EthInterface',
    wlaninterface: 'WlanInterface',
    wlannetworks: 'WlanNetworks',
    wlanscan: 'WlanScan',
    bwlimit: 'BwLimit',
    cellularbwlimit: 'CellularBwLimit',
    totalbwlimit: 'TotalBwLimit',
    setdestination: 'SetDestination',
    startstream: 'StartStream',
    stopstream: 'StopStream',
    makenewdest: 'MakeNewDest',
    selectzone: 'SelectZone',
  };

  let commandInput: string | undefined;
  const options: Record<string, string> = {};

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new UsageError(`Missing value for --${key}`);
      options[key] = value;
      i += 2;
    } else if (commandInput === undefined) {
      commandInput = arg;
      i += 1;
    } else {
      throw new UsageError(`Unexpected argument: ${arg}`);
    }
  }

  const command = commandInput ? commandMap[commandInput.toLowerCase()] : undefined;
  return { command, options };
}

function option(options: Record<string, string>, name: string, fallback?: string) {
  return options[name] || fallback;
}

function requireOption(options: Record<string, string>, name: string, fallback?: string) {
  const value = option(options, name, fallback);
  if (!value) throw new UsageError(`Missing required option --${name}`);
  return value;
}

function getAuthMethod(options: Record<string, string>): AuthMethod {
  const raw = (option(options, 'auth-method', process.env.AUTH_METHOD) ?? 'password').toLowerCase();
  if (raw !== 'password' && raw !== 'key') {
    throw new UsageError('--auth-method must be either password or key');
  }
  return raw;
}

function validateCommandOptions(command: Command, options: Record<string, string>) {
  const unitJsonCommands = new Set<Command>([
    'UnitStatus',
    'UnitStatusFull',
    'SignalQuality',
    'Bandwidth',
    'UnitConfiguration',
    'ModemInterface',
    'EthInterface',
    'WlanInterface',
    'WlanNetworks',
    'WlanScan',
    'BwLimit',
    'CellularBwLimit',
    'TotalBwLimit',
  ]);

  if (command === 'ListProviderProfiles') {
    if (!option(options, 'provider-id') && !option(options, 'provider-name')) {
      throw new UsageError('Missing required option --provider-id or --provider-name');
    }
  } else if (command === 'ListZones') {
    requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
  } else if (command === 'DestinationDetail') {
    requireOption(options, 'destination-id');
  } else if (command === 'SetDestination') {
    if (!option(options, 'unit') && !option(options, 'unit-id')) {
      requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
    }
    requireOption(options, 'destination-id');
  } else if (command === 'StartStream' || command === 'StopStream') {
    if (!option(options, 'unit') && !option(options, 'unit-id')) {
      requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
    }
  } else if (unitJsonCommands.has(command)) {
    if (!option(options, 'unit') && !option(options, 'unit-id')) {
      requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
    }
  } else if (command === 'MakeNewDest') {
    requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
    const destinationType = option(options, 'type', 'srt')!.toLowerCase();
    if (destinationType !== 'rtmp' && destinationType !== 'srt') {
      throw new UsageError('--type must be either rtmp or srt');
    }
    requireOption(options, 'provider-name');
    requireOption(options, 'profile');
    requireOption(options, 'stream-key');
    requireOption(options, 'ingress-url');
  } else if (command === 'SelectZone') {
    requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
    requireOption(options, 'zone', process.env.NEW_ZONE_ALIAS);
  }
}

function printTable(headers: string[], rows: string[][], rightAlignedColumns = new Set<number>()) {
  const widths = headers.map((header, index) => {
    const rowWidths = rows.map(row => row[index]?.length ?? 0);
    return Math.max(header.length, ...rowWidths);
  });
  const formatRow = (row: string[]) => row
    .map((cell, index) => rightAlignedColumns.has(index) ? cell.padStart(widths[index]) : cell.padEnd(widths[index]))
    .join('  ');

  console.log(formatRow(headers));
  console.log(widths.map(width => '-'.repeat(width)).join('  '));
  for (const row of rows) console.log(formatRow(row));
}

async function getApiContext(options: Record<string, string>): Promise<ApiContext> {
  let authHeaders: Record<string, string>;
  const injectedToken = process.env.BEARER_TOKEN;
  if (injectedToken) {
    // Bypasses token exchange entirely; useful for testing with a token grabbed from elsewhere.
    authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${injectedToken}`,
      'X-API-Key': process.env.GATEWAY_KEY ?? '',
      'Application-id': process.env.APP_ID ?? '',
    };
  } else {
    const authMethod = getAuthMethod(options);
    if (authMethod === 'key') {
      authHeaders = keyAuthHeaders();
    } else {
      const bearer = await getBearerToken();
      authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearer}`,
        'X-API-Key': process.env.GATEWAY_KEY ?? '',
        'Application-id': process.env.APP_ID ?? '',
      };
    }
  }

  const apiUrl = `${CENTRAL_API_BASE_URL}${CENTRAL_API_APP_PATH}`;
  const coreWebUrl = 'https://lu-central.liveu.tv/luc/luc-core-web/rest/v2';

  const inventories = await listInventories(apiUrl, authHeaders);
  if (!inventories?.length) throw new Error('No inventories returned for this user');
  const inventoryDbId = inventories[0].dbId;

  return { apiUrl, coreWebUrl, authHeaders, inventoryDbId };
}

async function findUnitByAlias(context: ApiContext, alias: string) {
  const units = await listUnits(context.apiUrl, context.inventoryDbId, context.authHeaders);
  const unit = units.find(u => u.alias === alias);
  if (!unit) {
    const aliases = units.map(u => u.alias).filter(Boolean);
    throw new Error(`No unit found with alias ${alias}. Available aliases: ${aliases.join(', ')}`);
  }
  return unit;
}

async function getUnitIdFromOptions(context: ApiContext, options: Record<string, string>) {
  const unitId = option(options, 'unit-id');
  if (unitId) return unitId;

  const unitAlias = requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
  const unit = await findUnitByAlias(context, unitAlias);
  return unit.uid;
}

async function printUnitStatus(context: ApiContext, unit: UnitSummary) {
  const status = await getUnitStatus(context.apiUrl, unit.uid, context.authHeaders);
  console.log(`Unit ${unit.alias ?? unit.uid} availability: ${status.availability}`);
  const videoState = status.applications?.video?.state;
  if (videoState) console.log(`Video application state: ${videoState}`);
  return status;
}

async function runListUnits(context: ApiContext) {
  const units = await listUnits(context.apiUrl, context.inventoryDbId, context.authHeaders);
  const rows = units.map(unit => [unit.alias ?? '(no alias)', unit.uid]);
  printTable(['Alias', 'BOSS ID'], rows, new Set([1]));
}

async function runListProviders(context: ApiContext) {
  const providers = await listStreamProviders(context.apiUrl, context.authHeaders);
  console.log(JSON.stringify(providers, null, 2));
}

async function getProviderIdFromOptions(context: ApiContext, options: Record<string, string>) {
  const providerId = option(options, 'provider-id');
  if (providerId) return providerId;

  const providerName = requireOption(options, 'provider-name');
  const providers = await listStreamProviders(context.apiUrl, context.authHeaders);
  const provider = providers.find(candidate => candidate.name === providerName);
  if (!provider?.dbId) throw new Error(`No provider found with name ${providerName}`);
  return String(provider.dbId);
}

async function runListProviderProfiles(context: ApiContext, options: Record<string, string>) {
  const providerId = await getProviderIdFromOptions(context, options);
  const profiles = await listStreamProviderProfiles(context.apiUrl, providerId, context.authHeaders);
  console.log(JSON.stringify(profiles, null, 2));
}

async function runListZones(context: ApiContext, options: Record<string, string>) {
  const unitAlias = requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
  const unit = await findUnitByAlias(context, unitAlias);
  await printUnitStatus(context, unit);
  const selectableChannels = await listSelectableZones(context.apiUrl, unit.uid, context.authHeaders);
  const rows = selectableChannels
    .filter(channel => channel.type === 'virtual')
    .map(channel => [channel.alias]);
  printTable(['Zone'], rows);
}

async function runListDestinations(context: ApiContext) {
  const destinations = await listInventoryDestinations(context.apiUrl, context.inventoryDbId, context.authHeaders);
  const rows = destinations.map(destination => [
    String(destination.id ?? destination.dbId ?? ''),
    destination.name ?? '',
    destination.streamingProvider ?? '',
    destination.type ?? '',
    destination.externalId ?? '',
  ]);
  printTable(['ID', 'Name', 'Provider', 'Type', 'External ID'], rows, new Set([0]));
}

async function runDestinationDetail(context: ApiContext, options: Record<string, string>) {
  const destinationId = requireOption(options, 'destination-id');
  const destination = await getDestinationDetail(
    context.coreWebUrl,
    context.inventoryDbId,
    destinationId,
    context.authHeaders
  );
  console.log(JSON.stringify(destination, null, 2));
}

async function runUnitJson(context: ApiContext, options: Record<string, string>, path: string, method: 'GET' | 'POST' = 'GET') {
  const unitId = await getUnitIdFromOptions(context, options);
  const result = method === 'POST'
    ? await postUnitJson(context.apiUrl, unitId, path, context.authHeaders)
    : await getUnitJson(context.apiUrl, unitId, path, context.authHeaders);
  console.log(JSON.stringify(result, null, 2));
}

async function runUnitInterfaceJson(context: ApiContext, options: Record<string, string>, interfaceType: 'eth' | 'modem' | 'wlan') {
  const port = option(options, 'port', '0');
  await runUnitJson(context, options, `/interfaces/${interfaceType}/${encodeURIComponent(port!)}/config`);
}

async function runSignalQuality(context: ApiContext, options: Record<string, string>) {
  const unitId = await getUnitIdFromOptions(context, options);
  const status = await getUnitStatusFull(context.apiUrl, unitId, context.authHeaders);
  const links = status.links ?? [];
  if (!links.length) {
    console.log(`Unit ${unitId} reported no connections.`);
    return;
  }

  const rows = links.map(link => [
    link.name ?? link.id ?? '(unnamed)',
    link.technology ?? '',
    link.connected ? 'yes' : 'no',
    link.downSignalQuality !== undefined ? String(link.downSignalQuality) : '',
    link.upSignalQuality !== undefined ? String(link.upSignalQuality) : '',
  ]);
  printTable(
    ['Connection', 'Technology', 'Connected', 'Down RSSI', 'Up RSSI'],
    rows,
    new Set([3, 4])
  );
}

async function runBandwidth(context: ApiContext, options: Record<string, string>) {
  const unitId = await getUnitIdFromOptions(context, options);
  const status = await getUnitStatusFull(context.apiUrl, unitId, context.authHeaders);

  console.log(`Unit ${unitId} availability: ${status.availability}`);
  console.log(`Video state: ${status.applications?.video?.state ?? 'idle'}`);
  console.log(`Total uplink:   ${status.totalUplinkKbps ?? 0} kbps`);
  console.log(`Total downlink: ${status.totalDownlinkKbps ?? 0} kbps`);

  const links = status.links ?? [];
  if (!links.length) {
    console.log('Unit reported no connections.');
    return;
  }

  const linkState = (link: UnitLinkSub) =>
    !link.enabled ? 'disabled' : link.connected ? 'connected' : 'not connected';

  const rows = links.map(link => [
    link.name ?? link.id ?? '(unnamed)',
    link.id ?? '',
    linkState(link),
    String(link.uplinkKbps ?? 0),
    String(link.downlinkKbps ?? 0),
  ]);
  printTable(['Connection', 'ID', 'Status', 'Up kbps', 'Down kbps'], rows, new Set([3, 4]));
}

async function runWlanNetworks(context: ApiContext, options: Record<string, string>) {
  const port = option(options, 'port', '0');
  await runUnitJson(context, options, `/interfaces/wlan/${encodeURIComponent(port!)}/wifi`);
}

async function runWlanScan(context: ApiContext, options: Record<string, string>) {
  const port = option(options, 'port', '0');
  await runUnitJson(context, options, `/interfaces/wlan/${encodeURIComponent(port!)}/wifi/scan`, 'POST');
}

async function runSetDestination(context: ApiContext, options: Record<string, string>) {
  const unitId = await getUnitIdFromOptions(context, options);
  const destinationId = Number(requireOption(options, 'destination-id'));
  if (!Number.isInteger(destinationId)) throw new UsageError('--destination-id must be a number');

  await setUnitDestination(context.apiUrl, unitId, context.authHeaders, destinationId);
  console.log(`Set unit ${unitId} destination to ${destinationId}`);
}

async function runStartStream(context: ApiContext, options: Record<string, string>) {
  const unitId = await getUnitIdFromOptions(context, options);
  await startUnitStream(context.apiUrl, unitId, context.authHeaders);
  console.log(`Started stream for unit ${unitId}`);
}

async function runStopStream(context: ApiContext, options: Record<string, string>) {
  const unitId = await getUnitIdFromOptions(context, options);
  await stopUnitStream(context.apiUrl, unitId, context.authHeaders);
  console.log(`Stopped stream for unit ${unitId}`);
}

async function runMakeNewDest(context: ApiContext, options: Record<string, string>) {
  const unitAlias = requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
  const destinationType = option(options, 'type', 'srt')!.toLowerCase() as DestinationType;

  const providerName = requireOption(options, 'provider-name');
  const profile = requireOption(options, 'profile');
  const streamKey = requireOption(options, 'stream-key');
  const ingressUrl = requireOption(options, 'ingress-url');
  const uniqueSuffix = new Date().toISOString().replace(/[:.]/g, '-');
  const destName = option(options, 'name', `API Example ${uniqueSuffix}`)!;
  const unit = await findUnitByAlias(context, unitAlias);
  await printUnitStatus(context, unit);

  const dest = await makeStreamDestination(
    context.apiUrl,
    context.inventoryDbId,
    context.authHeaders,
    destName,
    providerName,
    profile,
    streamKey,
    ingressUrl,
    destinationType
  );

  const newDestId = dest?.id as number | undefined;
  if (!newDestId) throw new Error('No Destination ID returned from create destination');
  await setUnitDestination(context.apiUrl, unit.uid, context.authHeaders, newDestId);
  console.log(`Created and selected destination ${newDestId}`);
}

async function runSelectZone(context: ApiContext, options: Record<string, string>) {
  const unitAlias = requireOption(options, 'unit', process.env.LOOK_FOR_UNIT);
  const zoneAlias = requireOption(options, 'zone', process.env.NEW_ZONE_ALIAS);
  const unit = await findUnitByAlias(context, unitAlias);
  await printUnitStatus(context, unit);
  const zoneResult = await setZone(context.apiUrl, unit.uid, context.authHeaders, zoneAlias);
  console.log('Set zone result:', zoneResult ?? '(no body)');
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));
  if (!command) {
    usage();
    process.exitCode = 1;
    return;
  }

  validateCommandOptions(command, options);

  const context = await getApiContext(options);
  if (command === 'ListUnits') await runListUnits(context);
  else if (command === 'ListProviders') await runListProviders(context);
  else if (command === 'ListProviderProfiles') await runListProviderProfiles(context, options);
  else if (command === 'ListZones') await runListZones(context, options);
  else if (command === 'ListDestinations') await runListDestinations(context);
  else if (command === 'DestinationDetail') await runDestinationDetail(context, options);
  else if (command === 'UnitStatus') await runUnitJson(context, options, '/status');
  else if (command === 'UnitStatusFull') await runUnitJson(context, options, '/status/full');
  else if (command === 'SignalQuality') await runSignalQuality(context, options);
  else if (command === 'Bandwidth') await runBandwidth(context, options);
  else if (command === 'UnitConfiguration') await runUnitJson(context, options, '/configuration');
  else if (command === 'ModemInterface') await runUnitInterfaceJson(context, options, 'modem');
  else if (command === 'EthInterface') await runUnitInterfaceJson(context, options, 'eth');
  else if (command === 'WlanInterface') await runUnitInterfaceJson(context, options, 'wlan');
  else if (command === 'WlanNetworks') await runWlanNetworks(context, options);
  else if (command === 'WlanScan') await runWlanScan(context, options);
  else if (command === 'BwLimit') await runUnitJson(context, options, '/bwLimitation');
  else if (command === 'CellularBwLimit') await runUnitJson(context, options, '/bwLimitation/cellular');
  else if (command === 'TotalBwLimit') await runUnitJson(context, options, '/bwLimitation/total');
  else if (command === 'SetDestination') await runSetDestination(context, options);
  else if (command === 'StartStream') await runStartStream(context, options);
  else if (command === 'StopStream') await runStopStream(context, options);
  else if (command === 'MakeNewDest') await runMakeNewDest(context, options);
  else if (command === 'SelectZone') await runSelectZone(context, options);
}

main().catch(err => {
  console.error('\nFatal error:', err instanceof Error ? err.message : err);
  if (err instanceof UsageError) usage();
  process.exitCode = 1;
});
