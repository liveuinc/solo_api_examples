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

Required values:

- `API_USERNAME`: LU-Central username.
- `API_PASSWORD`: LU-Central password.
- `API_KEY`: LU-Central API key.
- `APP_ID`: LU-Central application ID.

Optional values:

- `LOOK_FOR_UNIT`: Default unit alias for commands that accept `--unit`.
- `NEW_ZONE_ALIAS`: Default zone alias for `SelectZone`.
- `DEBUG_REQUESTS`: Set to `1` to log requests and responses.
- `DEBUG_SHOW_SECRETS`: Set to `1` to show secret values in debug logs. Leave this off for normal use.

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
