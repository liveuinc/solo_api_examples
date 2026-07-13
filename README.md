# LiveU Central API Examples

This repository contains small example scripts for controlling LiveU Solo units through the LU-Central API at `lu-central.liveu.tv`.

Each language example is intended to show the same core workflow:

- Authenticate with LU-Central.
- List inventories and units.
- Find a specific unit by alias.
- Read the unit status.
- Demonstrate common control operations, such as setting a destination or selecting a zone.

## Credentials

Each example uses a local `.env` file for API credentials and runtime settings. Do not commit real credentials to this repository.

Copy the `.env.example` file from the language example you want to run, rename it to `.env` in that same directory, and fill in your LU-Central values.

## Examples

### TypeScript

Location: `examples/typescript`

The TypeScript example uses Node.js, `ts-node`, and `dotenv`. It includes typed helper functions, a shared request wrapper, optional debug logging with secret redaction, and sample destination/zone control calls.

```sh
cd examples/typescript
npm install
cp .env.example .env
npm start -- ListUnits
```

### Python 3

Location: `examples/python3`

Planned. This will be added as a parallel example using the same `.env`-based configuration and the same general LU-Central workflow.
