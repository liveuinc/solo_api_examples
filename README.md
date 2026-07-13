# LiveU Central API Examples

This repository contains small example scripts for controlling LiveU Solo units through the LU-Central API at `lu-central.liveu.tv`.

**PLEASE NOTE** all use of the lu-central API requires prior authorization from LiveU and an Application ID included in each header.  Please contact LiveU support if you are interested in using the LiveU Solo API in order to receive an Application ID.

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

The Python 3 example mirrors the TypeScript commands and uses only the Python standard library, including a small local `.env` loader. It includes the same API workflows and optional debug logging with secret redaction.

```sh
cd examples/python3
cp .env.example .env
python3 liveu-solo-example.py ListUnits
```
