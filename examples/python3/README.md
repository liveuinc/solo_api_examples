# Python 3 Example

This example demonstrates how to control a LiveU Solo unit through the LU-Central API using Python 3.

It uses only the Python standard library, including a small local `.env` loader, so there are no pip dependencies.

## Setup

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
python3 liveu-solo-example.py <command> [options]
```

Command names are case-insensitive and match the TypeScript example.

### ListUnits

```sh
python3 liveu-solo-example.py ListUnits
```

### ListProviders

Lists the Solo stream providers that can be used when creating destinations.

```sh
python3 liveu-solo-example.py ListProviders
```

### ListProviderProfiles

```sh
python3 liveu-solo-example.py ListProviderProfiles --provider-id 123
```

```sh
python3 liveu-solo-example.py ListProviderProfiles --provider-name "SRT-OUT-Caller-Solo"
```

### ListZones

```sh
python3 liveu-solo-example.py ListZones --unit Stream_Tools_Demo
```

### ListDestinations

```sh
python3 liveu-solo-example.py ListDestinations
```

### DestinationDetail

```sh
python3 liveu-solo-example.py DestinationDetail --destination-id 4361421
```

### SetDestination

```sh
python3 liveu-solo-example.py SetDestination --unit Stream_Tools_Demo --destination-id 4361421
```

```sh
python3 liveu-solo-example.py SetDestination --unit-id 123456 --destination-id 4361421
```

### StartStream

Starts video streaming for a unit. You can identify the unit by alias or by the BOSS ID shown by `ListUnits`.

```sh
python3 liveu-solo-example.py StartStream --unit Stream_Tools_Demo
```

```sh
python3 liveu-solo-example.py StartStream --unit-id 123456
```

### StopStream

Stops video streaming for a unit. You can identify the unit by alias or by the BOSS ID shown by `ListUnits`.

```sh
python3 liveu-solo-example.py StopStream --unit Stream_Tools_Demo
```

```sh
python3 liveu-solo-example.py StopStream --unit-id 123456
```

### MakeNewDest

```sh
python3 liveu-solo-example.py MakeNewDest --unit Stream_Tools_Demo --provider-name "SRT-OUT-Caller-Solo" --profile "SRT-Out solo h265 1080p25/30" --stream-key "stream-key-or-id" --ingress-url "srt://example.com:8080" --type srt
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

```sh
python3 liveu-solo-example.py SelectZone --unit Stream_Tools_Demo --zone UK_London
```
