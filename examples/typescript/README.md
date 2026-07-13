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

- `LOOK_FOR_UNIT`: Unit alias to control. Defaults to `Stream_Tools_Demo`.
- `NEW_ZONE_ALIAS`: Zone alias used when the zone demo is enabled. Defaults to `UK_London`.
- `DEBUG_REQUESTS`: Set to `1` to log requests and responses.
- `DEBUG_SHOW_SECRETS`: Set to `1` to show secret values in debug logs. Leave this off for normal use.

## Run

```sh
npm start
```

The script currently authenticates, finds the requested unit, checks its status, and includes demo toggles for destination creation/selection and zone selection.
