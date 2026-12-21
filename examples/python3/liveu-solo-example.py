#!/usr/bin/env python3
"""
LiveU Solo API example using Python 3.

See README.md in this directory for setup and run instructions.
"""

from __future__ import annotations

import base64
import json
import os
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Union
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

Json = Union[dict[str, Any], list[Any], str, int, float, bool, None]


class UsageError(Exception):
    pass


@dataclass
class ApiContext:
    api_url: str
    core_web_url: str
    auth_headers: dict[str, str]
    inventory_db_id: int


def load_dotenv() -> None:
    env_path = Path(__file__).with_name(".env")
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_dotenv()

DEBUG_REQUESTS = os.environ.get("DEBUG_REQUESTS") == "1"
DEBUG_SHOW_SECRETS = os.environ.get("DEBUG_SHOW_SECRETS") == "1"

# Override in .env (CENTRAL_API_BASE_URL) to point at a non-production environment, e.g. staging.
CENTRAL_API_BASE_URL = os.environ.get("CENTRAL_API_BASE_URL") or "https://lu-central-api.liveu.tv"

# The path segment after the FQDN for the main REST API (API gateway routing can differ
# per environment). Override in .env (CENTRAL_API_APP_PATH) if your environment needs a
# different path, e.g. /luc/luc-core-web/rest/v2.
CENTRAL_API_APP_PATH = os.environ.get("CENTRAL_API_APP_PATH") or "/rest-v2/v2"


def redact(value: Optional[str]) -> Optional[str]:
    if not value:
        return value
    if DEBUG_SHOW_SECRETS:
        return value
    return "****" if len(value) <= 8 else f"{value[:4]}...{value[-4:]}"


def redact_headers(headers: dict[str, str]) -> dict[str, str | None]:
    secret_keys = {"authorization", "x-api-key", "proxy-authorization"}
    return {
        key: redact(value) if key.lower() in secret_keys else value
        for key, value in headers.items()
    }


def make_request(
    url: str,
    method: str,
    headers: dict[str, str],
    body: Optional[Json] = None,
) -> Json:
    encoded_body = None
    if body is not None:
        encoded_body = json.dumps(body).encode("utf-8")

    if DEBUG_REQUESTS:
        print(f"\nRequest {method} {url}")
        print("  Headers:", json.dumps(redact_headers(headers), indent=2))
        if body is not None:
            print("  Body:", json.dumps(body, indent=2))

    request = Request(url, data=encoded_body, headers=headers, method=method)

    try:
        with urlopen(request) as response:
            status = response.status
            reason = response.reason
            response_headers = dict(response.headers.items())
            response_body = response.read()
    except HTTPError as err:
        error_body = err.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {err.code} {err.reason} for {url}\n{error_body}") from err

    if DEBUG_REQUESTS:
        print(f"Response {status} {reason}")
        print("  Headers:", json.dumps(response_headers, indent=2))

    if status == 204 or response_headers.get("Content-Length") == "0":
        return None

    text = response_body.decode("utf-8")
    content_type = response_headers.get("Content-Type", "")
    if "application/json" in content_type:
        return json.loads(text)
    return text


def basic_auth(username: Optional[str], password: Optional[str]) -> str:
    if not username or not password:
        raise RuntimeError("Missing API_USERNAME or API_PASSWORD")
    token = base64.b64encode(f"{username}:{password}".encode("utf-8")).decode("ascii")
    return f"Basic {token}"


def key_auth_headers() -> dict[str, str]:
    key = os.environ.get("CENTRAL_API_KEY")
    secret = os.environ.get("CENTRAL_API_SECRET")
    if not key or not secret:
        raise RuntimeError("Missing CENTRAL_API_KEY or CENTRAL_API_SECRET")
    return {
        "Content-Type": "application/json",
        "Authorization": f"luc-api-key {key}:{secret}",
        "X-API-Key": os.environ.get("GATEWAY_KEY", ""),
        "Application-id": os.environ.get("APP_ID", ""),
    }


def get_bearer_token() -> str:
    url = f"{CENTRAL_API_BASE_URL}/auth/login/token_grant"

    first_headers = {
        "Content-Type": "application/json",
        "X-API-Key": os.environ.get("GATEWAY_KEY", ""),
        "Authorization": basic_auth(os.environ.get("API_USERNAME"), os.environ.get("API_PASSWORD")),
    }
    first = make_request(url, "POST", first_headers, {"token_type": "sso"})
    sso = first.get("access_token") if isinstance(first, dict) else None
    if not sso:
        raise RuntimeError("SSO token not found in first response")

    second_headers = {
        "Content-Type": "application/json",
        "X-API-Key": os.environ.get("GATEWAY_KEY", ""),
        "Authorization": f"luc-sso {sso}",
    }
    second = make_request(url, "POST", second_headers)
    bearer = second.get("access_token") if isinstance(second, dict) else None
    if not bearer:
        raise RuntimeError("Bearer token not found in second response")
    return str(bearer)


def list_inventories(api_url: str, auth_headers: dict[str, str]) -> list[dict[str, Any]]:
    result = make_request(f"{api_url}/inventories", "GET", auth_headers)
    return result if isinstance(result, list) else []


def list_units(api_url: str, inventory_db_id: int, auth_headers: dict[str, str]) -> list[dict[str, Any]]:
    url = f"{api_url}/inventories/{inventory_db_id}/units?offset=0&limit=1000"
    result = make_request(url, "GET", auth_headers)
    return result if isinstance(result, list) else []


def list_inventory_destinations(api_url: str, inventory_db_id: int, auth_headers: dict[str, str]) -> list[dict[str, Any]]:
    result = make_request(f"{api_url}/inventories/{inventory_db_id}/destinations", "GET", auth_headers)
    return result if isinstance(result, list) else []


def list_stream_providers(api_url: str, auth_headers: dict[str, str]) -> list[dict[str, Any]]:
    url = f"{api_url}/streamProviders?offset=0&limit=500&searchKey=domain&searchValue=solo"
    result = make_request(url, "GET", auth_headers)
    return result if isinstance(result, list) else []


def list_stream_provider_profiles(api_url: str, provider_id: str, auth_headers: dict[str, str]) -> Json:
    return make_request(f"{api_url}/streamProviders/{provider_id}/streamMediaProfiles", "GET", auth_headers)


def get_unit_status(api_url: str, uid: str, auth_headers: dict[str, str]) -> dict[str, Any]:
    result = make_request(f"{api_url}/units/{uid}/status", "GET", auth_headers)
    return result if isinstance(result, dict) else {}


def get_unit_json(api_url: str, uid: str, path: str, auth_headers: dict[str, str]) -> Json:
    return make_request(f"{api_url}/units/{uid}{path}", "GET", auth_headers)


def get_unit_status_full(api_url: str, uid: str, auth_headers: dict[str, str]) -> dict[str, Any]:
    result = make_request(f"{api_url}/units/{uid}/status/full", "GET", auth_headers)
    return result if isinstance(result, dict) else {}


def post_unit_json(api_url: str, uid: str, path: str, auth_headers: dict[str, str]) -> Json:
    return make_request(f"{api_url}/units/{uid}{path}", "POST", auth_headers)


def make_stream_destination(
    api_url: str,
    inventory_db_id: int,
    headers: dict[str, str],
    dest_name: str,
    provider_name: str,
    stream_profile: str,
    stream_key: str,
    ingress_url: str,
    destination_type: str,
) -> dict[str, Any]:
    streaming_ingest: dict[str, Any] = {"primaryUrl": ingress_url}
    if destination_type == "srt":
        streaming_ingest["streamingSrt"] = {"mode": "caller", "latency": 200, "passphrase": ""}

    body = {
        "name": dest_name,
        "inventoryId": inventory_db_id,
        "type": "stream",
        "streamingProvider": provider_name,
        "externalId": dest_name,
        "streamingDestinationOverrides": [
            {
                "streamingProfile": stream_profile,
                "streamId": stream_key,
            }
        ],
        "streamingIngest": streaming_ingest,
    }
    result = make_request(f"{api_url}/destinations", "POST", headers, body)
    return result if isinstance(result, dict) else {}


def set_unit_destination(api_url: str, uid: str, headers: dict[str, str], destination_id: int) -> None:
    url = f"{api_url}/units/{uid}/destinations/selected"
    make_request(url, "PUT", headers, {"solo": {"destination": destination_id}})


def start_unit_stream(api_url: str, uid: str, headers: dict[str, str]) -> None:
    make_request(f"{api_url}/units/{uid}/stream", "POST", headers)


def stop_unit_stream(api_url: str, uid: str, headers: dict[str, str]) -> None:
    make_request(f"{api_url}/units/{uid}/stream", "DELETE", headers)


def list_selectable_zones(api_url: str, uid: str, headers: dict[str, str]) -> list[dict[str, Any]]:
    result = make_request(f"{api_url}/units/{uid}/selectableChannelsLight", "GET", headers)
    return result if isinstance(result, list) else []


def get_destination_detail(core_web_url: str, inventory_db_id: int, destination_id: str, headers: dict[str, str]) -> Json:
    url = f"{core_web_url}/inventories/{inventory_db_id}/destinations/{destination_id}"
    return make_request(url, "GET", headers)


def set_zone(api_url: str, uid: str, headers: dict[str, str], alias: str) -> Json:
    return make_request(f"{api_url}/units/{uid}/channels/selected", "PUT", headers, {"alias": alias})


def usage() -> None:
    print(
        """
Usage:
  python3 liveu-solo-example.py <command> [options]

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
"""
    )


def parse_args(argv: list[str]) -> tuple[Optional[str], dict[str, str]]:
    command_map = {
        "listunits": "ListUnits",
        "listproviders": "ListProviders",
        "listproviderprofiles": "ListProviderProfiles",
        "listzones": "ListZones",
        "listdestinations": "ListDestinations",
        "destinationdetail": "DestinationDetail",
        "unitstatus": "UnitStatus",
        "unitstatusfull": "UnitStatusFull",
        "signalquality": "SignalQuality",
        "bandwidth": "Bandwidth",
        "unitconfiguration": "UnitConfiguration",
        "modeminterface": "ModemInterface",
        "ethinterface": "EthInterface",
        "wlaninterface": "WlanInterface",
        "wlannetworks": "WlanNetworks",
        "wlanscan": "WlanScan",
        "bwlimit": "BwLimit",
        "cellularbwlimit": "CellularBwLimit",
        "totalbwlimit": "TotalBwLimit",
        "setdestination": "SetDestination",
        "startstream": "StartStream",
        "stopstream": "StopStream",
        "makenewdest": "MakeNewDest",
        "selectzone": "SelectZone",
    }

    command_input: Optional[str] = None
    options: dict[str, str] = {}

    index = 0
    while index < len(argv):
        arg = argv[index]
        if arg.startswith("--"):
            key = arg[2:]
            if index + 1 >= len(argv) or argv[index + 1].startswith("--"):
                raise UsageError(f"Missing value for --{key}")
            options[key] = argv[index + 1]
            index += 2
        elif command_input is None:
            command_input = arg
            index += 1
        else:
            raise UsageError(f"Unexpected argument: {arg}")

    command = command_map.get(command_input.lower()) if command_input else None
    return command, options


def option(options: dict[str, str], name: str, fallback: Optional[str] = None) -> Optional[str]:
    return options.get(name) or fallback


def require_option(options: dict[str, str], name: str, fallback: Optional[str] = None) -> str:
    value = option(options, name, fallback)
    if not value:
        raise UsageError(f"Missing required option --{name}")
    return value


def get_auth_method(options: dict[str, str]) -> str:
    raw = (option(options, "auth-method", os.environ.get("AUTH_METHOD")) or "password").lower()
    if raw not in {"password", "key"}:
        raise UsageError("--auth-method must be either password or key")
    return raw


def validate_command_options(command: str, options: dict[str, str]) -> None:
    unit_json_commands = {
        "UnitStatus",
        "UnitStatusFull",
        "SignalQuality",
        "Bandwidth",
        "UnitConfiguration",
        "ModemInterface",
        "EthInterface",
        "WlanInterface",
        "WlanNetworks",
        "WlanScan",
        "BwLimit",
        "CellularBwLimit",
        "TotalBwLimit",
    }

    if command == "ListProviderProfiles":
        if not option(options, "provider-id") and not option(options, "provider-name"):
            raise UsageError("Missing required option --provider-id or --provider-name")
    elif command == "ListZones":
        require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    elif command == "DestinationDetail":
        require_option(options, "destination-id")
    elif command == "SetDestination":
        if not option(options, "unit") and not option(options, "unit-id"):
            require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
        require_option(options, "destination-id")
    elif command in {"StartStream", "StopStream"}:
        if not option(options, "unit") and not option(options, "unit-id"):
            require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    elif command in unit_json_commands:
        if not option(options, "unit") and not option(options, "unit-id"):
            require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    elif command == "MakeNewDest":
        require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
        destination_type = require_option(options, "type", "srt").lower()
        if destination_type not in {"rtmp", "srt"}:
            raise UsageError("--type must be either rtmp or srt")
        require_option(options, "provider-name")
        require_option(options, "profile")
        require_option(options, "stream-key")
        require_option(options, "ingress-url")
    elif command == "SelectZone":
        require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
        require_option(options, "zone", os.environ.get("NEW_ZONE_ALIAS"))


def print_table(headers: list[str], rows: list[list[str]], right_aligned_columns: Optional[set[int]] = None) -> None:
    right_aligned_columns = right_aligned_columns or set()
    widths = [
        max([len(header)] + [len(row[index]) if index < len(row) else 0 for row in rows])
        for index, header in enumerate(headers)
    ]

    def format_row(row: list[str]) -> str:
        cells = []
        for index, cell in enumerate(row):
            cells.append(cell.rjust(widths[index]) if index in right_aligned_columns else cell.ljust(widths[index]))
        return "  ".join(cells)

    print(format_row(headers))
    print("  ".join("-" * width for width in widths))
    for row in rows:
        print(format_row(row))


def get_api_context(options: dict[str, str]) -> ApiContext:
    injected_token = os.environ.get("BEARER_TOKEN")
    if injected_token:
        # Bypasses token exchange entirely; useful for testing with a token grabbed from elsewhere.
        auth_headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {injected_token}",
            "X-API-Key": os.environ.get("GATEWAY_KEY", ""),
            "Application-id": os.environ.get("APP_ID", ""),
        }
    else:
        auth_method = get_auth_method(options)
        if auth_method == "key":
            auth_headers = key_auth_headers()
        else:
            bearer = get_bearer_token()
            auth_headers = {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {bearer}",
                "X-API-Key": os.environ.get("GATEWAY_KEY", ""),
                "Application-id": os.environ.get("APP_ID", ""),
            }

    api_url = f"{CENTRAL_API_BASE_URL}{CENTRAL_API_APP_PATH}"
    core_web_url = "https://lu-central.liveu.tv/luc/luc-core-web/rest/v2"

    inventories = list_inventories(api_url, auth_headers)
    if not inventories:
        raise RuntimeError("No inventories returned for this user")
    inventory_db_id = int(inventories[0]["dbId"])
    return ApiContext(api_url, core_web_url, auth_headers, inventory_db_id)


def find_unit_by_alias(context: ApiContext, alias: str) -> dict[str, Any]:
    units = list_units(context.api_url, context.inventory_db_id, context.auth_headers)
    for unit in units:
        if unit.get("alias") == alias:
            return unit

    aliases = [str(unit.get("alias")) for unit in units if unit.get("alias")]
    raise RuntimeError(f"No unit found with alias {alias}. Available aliases: {', '.join(aliases)}")


def get_unit_id_from_options(context: ApiContext, options: dict[str, str]) -> str:
    unit_id = option(options, "unit-id")
    if unit_id:
        return unit_id

    unit_alias = require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    unit = find_unit_by_alias(context, unit_alias)
    return str(unit["uid"])


def print_unit_status(context: ApiContext, unit: dict[str, Any]) -> dict[str, Any]:
    status = get_unit_status(context.api_url, str(unit["uid"]), context.auth_headers)
    print(f"Unit {unit.get('alias') or unit['uid']} availability: {status.get('availability')}")
    video_state = status.get("applications", {}).get("video", {}).get("state")
    if video_state:
        print(f"Video application state: {video_state}")
    return status


def run_list_units(context: ApiContext) -> None:
    units = list_units(context.api_url, context.inventory_db_id, context.auth_headers)
    rows = [[str(unit.get("alias") or "(no alias)"), str(unit.get("uid") or "")] for unit in units]
    print_table(["Alias", "BOSS ID"], rows, {1})


def run_list_providers(context: ApiContext) -> None:
    providers = list_stream_providers(context.api_url, context.auth_headers)
    print(json.dumps(providers, indent=2))


def get_provider_id_from_options(context: ApiContext, options: dict[str, str]) -> str:
    provider_id = option(options, "provider-id")
    if provider_id:
        return provider_id

    provider_name = require_option(options, "provider-name")
    providers = list_stream_providers(context.api_url, context.auth_headers)
    for provider in providers:
        if provider.get("name") == provider_name and provider.get("dbId") is not None:
            return str(provider["dbId"])
    raise RuntimeError(f"No provider found with name {provider_name}")


def run_list_provider_profiles(context: ApiContext, options: dict[str, str]) -> None:
    provider_id = get_provider_id_from_options(context, options)
    profiles = list_stream_provider_profiles(context.api_url, provider_id, context.auth_headers)
    print(json.dumps(profiles, indent=2))


def run_list_zones(context: ApiContext, options: dict[str, str]) -> None:
    unit_alias = require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    unit = find_unit_by_alias(context, unit_alias)
    print_unit_status(context, unit)
    selectable_channels = list_selectable_zones(context.api_url, str(unit["uid"]), context.auth_headers)
    rows = [[str(channel.get("alias") or "")] for channel in selectable_channels if channel.get("type") == "virtual"]
    print_table(["Zone"], rows)


def run_list_destinations(context: ApiContext) -> None:
    destinations = list_inventory_destinations(context.api_url, context.inventory_db_id, context.auth_headers)
    rows = [
        [
            str(destination.get("id") or destination.get("dbId") or ""),
            str(destination.get("name") or ""),
            str(destination.get("streamingProvider") or ""),
            str(destination.get("type") or ""),
            str(destination.get("externalId") or ""),
        ]
        for destination in destinations
    ]
    print_table(["ID", "Name", "Provider", "Type", "External ID"], rows, {0})


def run_destination_detail(context: ApiContext, options: dict[str, str]) -> None:
    destination_id = require_option(options, "destination-id")
    destination = get_destination_detail(context.core_web_url, context.inventory_db_id, destination_id, context.auth_headers)
    print(json.dumps(destination, indent=2))


def run_unit_json(context: ApiContext, options: dict[str, str], path: str, method: str = "GET") -> None:
    unit_id = get_unit_id_from_options(context, options)
    if method == "POST":
        result = post_unit_json(context.api_url, unit_id, path, context.auth_headers)
    else:
        result = get_unit_json(context.api_url, unit_id, path, context.auth_headers)
    print(json.dumps(result, indent=2))


def run_unit_interface_json(context: ApiContext, options: dict[str, str], interface_type: str) -> None:
    port = require_option(options, "port", "0")
    run_unit_json(context, options, f"/interfaces/{interface_type}/{quote(port, safe='')}/config")


def run_signal_quality(context: ApiContext, options: dict[str, str]) -> None:
    unit_id = get_unit_id_from_options(context, options)
    status = get_unit_status_full(context.api_url, unit_id, context.auth_headers)
    links = status.get("links") or []
    if not links:
        print(f"Unit {unit_id} reported no connections.")
        return

    rows = [
        [
            str(link.get("name") or link.get("id") or "(unnamed)"),
            str(link.get("technology") or ""),
            "yes" if link.get("connected") else "no",
            str(link["downSignalQuality"]) if link.get("downSignalQuality") is not None else "",
            str(link["upSignalQuality"]) if link.get("upSignalQuality") is not None else "",
        ]
        for link in links
    ]
    print_table(["Connection", "Technology", "Connected", "Down RSSI", "Up RSSI"], rows, {3, 4})


def run_bandwidth(context: ApiContext, options: dict[str, str]) -> None:
    unit_id = get_unit_id_from_options(context, options)
    status = get_unit_status_full(context.api_url, unit_id, context.auth_headers)

    video = (status.get("applications") or {}).get("video") or {}
    print(f"Unit {unit_id} availability: {status.get('availability')}")
    print(f"Video state: {video.get('state') or 'idle'}")
    print(f"Total uplink:   {status.get('totalUplinkKbps', 0)} kbps")
    print(f"Total downlink: {status.get('totalDownlinkKbps', 0)} kbps")

    links = status.get("links") or []
    if not links:
        print("Unit reported no connections.")
        return

    def link_state(link: dict[str, Any]) -> str:
        if not link.get("enabled"):
            return "disabled"
        return "connected" if link.get("connected") else "not connected"

    rows = [
        [
            str(link.get("name") or link.get("id") or "(unnamed)"),
            str(link.get("id") or ""),
            link_state(link),
            str(link.get("uplinkKbps", 0)),
            str(link.get("downlinkKbps", 0)),
        ]
        for link in links
    ]
    print_table(["Connection", "ID", "Status", "Up kbps", "Down kbps"], rows, {3, 4})


def run_wlan_networks(context: ApiContext, options: dict[str, str]) -> None:
    port = require_option(options, "port", "0")
    run_unit_json(context, options, f"/interfaces/wlan/{quote(port, safe='')}/wifi")


def run_wlan_scan(context: ApiContext, options: dict[str, str]) -> None:
    port = require_option(options, "port", "0")
    run_unit_json(context, options, f"/interfaces/wlan/{quote(port, safe='')}/wifi/scan", "POST")


def run_set_destination(context: ApiContext, options: dict[str, str]) -> None:
    unit_id = get_unit_id_from_options(context, options)
    destination_id_text = require_option(options, "destination-id")
    if not destination_id_text.isdigit():
        raise UsageError("--destination-id must be a number")
    destination_id = int(destination_id_text)

    set_unit_destination(context.api_url, unit_id, context.auth_headers, destination_id)
    print(f"Set unit {unit_id} destination to {destination_id}")


def run_start_stream(context: ApiContext, options: dict[str, str]) -> None:
    unit_id = get_unit_id_from_options(context, options)
    start_unit_stream(context.api_url, unit_id, context.auth_headers)
    print(f"Started stream for unit {unit_id}")


def run_stop_stream(context: ApiContext, options: dict[str, str]) -> None:
    unit_id = get_unit_id_from_options(context, options)
    stop_unit_stream(context.api_url, unit_id, context.auth_headers)
    print(f"Stopped stream for unit {unit_id}")


def run_make_new_dest(context: ApiContext, options: dict[str, str]) -> None:
    unit_alias = require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    destination_type = require_option(options, "type", "srt").lower()
    provider_name = require_option(options, "provider-name")
    profile = require_option(options, "profile")
    stream_key = require_option(options, "stream-key")
    ingress_url = require_option(options, "ingress-url")
    suffix = datetime.now(timezone.utc).isoformat().replace(":", "-").replace(".", "-")
    dest_name = require_option(options, "name", f"API Example {suffix}")
    unit = find_unit_by_alias(context, unit_alias)
    print_unit_status(context, unit)

    dest = make_stream_destination(
        context.api_url,
        context.inventory_db_id,
        context.auth_headers,
        dest_name,
        provider_name,
        profile,
        stream_key,
        ingress_url,
        destination_type,
    )
    new_dest_id = dest.get("id")
    if not new_dest_id:
        raise RuntimeError("No Destination ID returned from create destination")
    set_unit_destination(context.api_url, str(unit["uid"]), context.auth_headers, int(new_dest_id))
    print(f"Created and selected destination {new_dest_id}")


def run_select_zone(context: ApiContext, options: dict[str, str]) -> None:
    unit_alias = require_option(options, "unit", os.environ.get("LOOK_FOR_UNIT"))
    zone_alias = require_option(options, "zone", os.environ.get("NEW_ZONE_ALIAS"))
    unit = find_unit_by_alias(context, unit_alias)
    print_unit_status(context, unit)
    result = set_zone(context.api_url, str(unit["uid"]), context.auth_headers, zone_alias)
    print("Set zone result:", result if result is not None else "(no body)")


def main() -> int:
    try:
        command, options = parse_args(sys.argv[1:])
        if not command:
            usage()
            return 1

        validate_command_options(command, options)
        context = get_api_context(options)

        if command == "ListUnits":
            run_list_units(context)
        elif command == "ListProviders":
            run_list_providers(context)
        elif command == "ListProviderProfiles":
            run_list_provider_profiles(context, options)
        elif command == "ListZones":
            run_list_zones(context, options)
        elif command == "ListDestinations":
            run_list_destinations(context)
        elif command == "DestinationDetail":
            run_destination_detail(context, options)
        elif command == "UnitStatus":
            run_unit_json(context, options, "/status")
        elif command == "UnitStatusFull":
            run_unit_json(context, options, "/status/full")
        elif command == "SignalQuality":
            run_signal_quality(context, options)
        elif command == "Bandwidth":
            run_bandwidth(context, options)
        elif command == "UnitConfiguration":
            run_unit_json(context, options, "/configuration")
        elif command == "ModemInterface":
            run_unit_interface_json(context, options, "modem")
        elif command == "EthInterface":
            run_unit_interface_json(context, options, "eth")
        elif command == "WlanInterface":
            run_unit_interface_json(context, options, "wlan")
        elif command == "WlanNetworks":
            run_wlan_networks(context, options)
        elif command == "WlanScan":
            run_wlan_scan(context, options)
        elif command == "BwLimit":
            run_unit_json(context, options, "/bwLimitation")
        elif command == "CellularBwLimit":
            run_unit_json(context, options, "/bwLimitation/cellular")
        elif command == "TotalBwLimit":
            run_unit_json(context, options, "/bwLimitation/total")
        elif command == "SetDestination":
            run_set_destination(context, options)
        elif command == "StartStream":
            run_start_stream(context, options)
        elif command == "StopStream":
            run_stop_stream(context, options)
        elif command == "MakeNewDest":
            run_make_new_dest(context, options)
        elif command == "SelectZone":
            run_select_zone(context, options)

        return 0
    except Exception as err:
        print(f"\nFatal error: {err}", file=sys.stderr)
        if isinstance(err, UsageError):
            usage()
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
