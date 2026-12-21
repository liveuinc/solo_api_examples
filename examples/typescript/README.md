# TypeScript Example

This example demonstrates how to control a LiveU Solo unit through the LU-Central API using TypeScript and Node.js.

## Setup

Install dependencies from this directory:

```sh
npm install
```

Copy the sample environment file and fill in your LU-Central credentials:

```sh
cp .env.example .env
```

## Environment

Required values for the default `password` auth method:

- `API_USERNAME`: LU-Central username.
- `API_PASSWORD`: LU-Central password.
- `GATEWAY_KEY`: LU-Central "Gateway Key", sent as the `X-API-Key` header.
- `APP_ID`: LU-Central application ID.

Required values for the `key` auth method:

- `CENTRAL_API_KEY`: LU-Central "API Key" (not the Gateway Key), used in `Authorization: luc-api-key {key}:{secret}`.
- `CENTRAL_API_SECRET`: LU-Central API secret, shown when the API key is created.
- `APP_ID`: LU-Central application ID.

Optional values:

- `AUTH_METHOD`: `password` (default) or `key`. Sets the default auth method; overridable per run with `--auth-method`.
- `CENTRAL_API_BASE_URL`: Defaults to `https://lu-central-api.liveu.tv`. Set to point at another environment, e.g. `https://luc-staging-api.liveu-rnd.com` for staging.
- `CENTRAL_API_APP_PATH`: Defaults to `/rest-v2/v2`. The path after the FQDN for the main REST API; API gateway routing can differ per environment, e.g. `/luc/luc-core-web/rest/v2` for staging.
- `BEARER_TOKEN`: If set, skips the token exchange entirely and uses this value directly as the bearer token. Overrides `AUTH_METHOD`/`--auth-method`. Useful for testing with a token obtained elsewhere.
- `LOOK_FOR_UNIT`: Default unit alias for commands that accept `--unit`.
- `NEW_ZONE_ALIAS`: Default zone alias for `SelectZone`.
- `DEBUG_REQUESTS`: Set to `1` to log requests and responses.
- `DEBUG_SHOW_SECRETS`: Set to `1` to show secret values in debug logs. Leave this off for normal use.

## Authentication methods

This example supports both LU-Central authentication methods so you can compare their behavior:

- `password` (default): exchanges `API_USERNAME`/`API_PASSWORD` for an SSO token, then a bearer token, and sends it as `Authorization: Bearer <token>` along with `X-API-Key` and `Application-id`.
- `key`: sends `CENTRAL_API_KEY`/`CENTRAL_API_SECRET` directly as `Authorization: luc-api-key {key}:{secret}` along with `Application-id` on every request — no token exchange, and no `X-API-Key` header. Note that a key/secret pair cannot be used to log in to LU-Central itself.

Select the method with `--auth-method password` or `--auth-method key` on any command, or set `AUTH_METHOD` in `.env` to change the default:

```sh
npm start -- ListUnits --auth-method key
```

## Commands

```sh
npm start -- <command> [options]
```

Command names are case-insensitive.

### ListUnits

Lists the units in the first inventory returned for the API user.

```sh
npm start -- ListUnits
```

### ListProviders

Lists the Solo stream providers that can be used when creating destinations.

```sh
npm start -- ListProviders
```

### ListProviderProfiles

Lists the stream media profiles for a provider. You can identify the provider by ID or by name from `ListProviders`.

```sh
npm start -- ListProviderProfiles --provider-id 123
```

```sh
npm start -- ListProviderProfiles --provider-name "SRT-OUT-Caller-Solo"
```

### ListZones

Lists selectable zones for a unit. This uses the selectable channels API and shows only entries where `type` is `virtual`.

```sh
npm start -- ListZones --unit Stream_Tools_Demo
```

If `--unit` is omitted, the script uses `LOOK_FOR_UNIT` from `.env`.

### ListDestinations

Lists destinations in the current user's inventory.

```sh
npm start -- ListDestinations
```

### DestinationDetail

Displays the full destination detail JSON for a destination ID returned by `ListDestinations`.

```sh
npm start -- DestinationDetail --destination-id 4361421
```

### Unit Status And Interfaces

These commands dump raw JSON for status, configuration, bandwidth limits, and interface/modem details. Use `--unit-id` with the BOSS ID from `ListUnits`, or `--unit` with an alias. Interface commands default to `--port 0`.

`UnitStatusFull` shows the full list of unit interfaces, including modem, eth, and wlan entries. Use each interface's `id` value as the `--port` value for the matching command. For example, `EthInterface` expects values like `eth0`, matching the eth interface `id` shown by `UnitStatusFull`; `WlanInterface` follows the same pattern. `ModemInterface` expects the modem number, such as `0` or `1`, matching how modems appear in `UnitStatusFull`.

`EthInterface` and `WlanInterface` include the interface MAC address in their JSON responses, if you are looking for MAC addresses.

```sh
npm start -- UnitStatus --unit-id 123456
npm start -- UnitStatusFull --unit-id 123456
npm start -- UnitConfiguration --unit-id 123456
npm start -- ModemInterface --unit-id 123456 --port 0
npm start -- EthInterface --unit-id 123456 --port eth0
npm start -- WlanInterface --unit-id 123456 --port wlan0
npm start -- WlanNetworks --unit-id 123456 --port 0
npm start -- WlanScan --unit-id 123456 --port 0
npm start -- BwLimit --unit-id 123456
npm start -- CellularBwLimit --unit-id 123456
npm start -- TotalBwLimit --unit-id 123456
```

### SignalQuality

Calls the same `/status/full` endpoint as `UnitStatusFull`, then parses its `links` array into a table showing each connection's technology, connected state, and RSSI signal quality (`downSignalQuality` / `upSignalQuality`).

```sh
npm start -- SignalQuality --unit-id 123456
```

### Bandwidth

Calls the same `/status/full` endpoint as `UnitStatusFull` and prints the unit's video state, total uplink/downlink bit rate (`totalUplinkKbps` / `totalDownlinkKbps`), and a per-connection table with each connection's status and bit rate (`uplinkKbps` / `downlinkKbps`). Status is derived from the `enabled` and `connected` flags: `disabled`, `not connected`, or `connected`. Unused interfaces are listed too, with zero bit rate.

```sh
npm start -- Bandwidth --unit-id 123456
```

### Unit Audio Configuration

`UnitConfiguration` contains an `audio` section with `numberOfChannels`. Use that value to check whether a unit is currently set to 2 or 4 audio channels. This applies only to SDI units.

### SetDestination

Sets the selected destination for a unit. You can identify the unit by alias or by the BOSS ID shown by `ListUnits`.

```sh
npm start -- SetDestination --unit Stream_Tools_Demo --destination-id 4361421
```

```sh
npm start -- SetDestination --unit-id 123456 --destination-id 4361421
```

### StartStream

Starts video streaming for a unit. You can identify the unit by alias or by the BOSS ID shown by `ListUnits`.

```sh
npm start -- StartStream --unit Stream_Tools_Demo
```

```sh
npm start -- StartStream --unit-id 123456
```

### StopStream

Stops video streaming for a unit. You can identify the unit by alias or by the BOSS ID shown by `ListUnits`.

```sh
npm start -- StopStream --unit Stream_Tools_Demo
```

```sh
npm start -- StopStream --unit-id 123456
```

### MakeNewDest

Creates a new destination and selects it on the unit.

```sh
npm start -- MakeNewDest --unit Stream_Tools_Demo --provider-name "SRT-OUT-Caller-Solo" --profile "SRT-Out solo h265 1080p25/30" --stream-key "stream-key-or-id" --ingress-url "srt://example.com:8080" --type srt
```

Options:

- `--unit`: Unit alias. Defaults to `LOOK_FOR_UNIT` from `.env`.
- `--provider-name`: Streaming provider name from `ListProviders`.
- `--profile`: Streaming profile name from `ListProviderProfiles`.
- `--name`: Destination name. Defaults to a timestamped `API Example ...` name.
- `--stream-key`: Stream key or stream ID.
- `--ingress-url`: RTMP or SRT ingest URL.
- `--type`: `srt` or `rtmp`. Defaults to `srt`; this controls the ingest-specific body shape.

### SelectZone

Selects a zone for a unit.

```sh
npm start -- SelectZone --unit Stream_Tools_Demo --zone UK_London
```

If `--unit` or `--zone` is omitted, the script uses `LOOK_FOR_UNIT` or `NEW_ZONE_ALIAS` from `.env`.
