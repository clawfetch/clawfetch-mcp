# Changelog

All notable changes to `@clawfetch/mcp` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.3] - 2026-12-17

### Fixed
- `fetch_url` and `render_page` returned the page title only: the API sends the body in `text`, the tools read `content`, which the bundled SDK never filled. Both now read `text` (with `content` as fallback).
- `extract_data` printed an empty JSON block: the API's shape is flat (`type` + fields), the tool printed `result.data`. It now prints the fields (via SDK 0.3.2's `data`, else the flat fields).
- `research_topic` threw `result.sources is not iterable` after payment: the API returns `sources` as a count and the list as `results`. The tool now renders the ranked results with their text and the source count; its description no longer promises a "summary".
- Bundled `@clawfetch/sdk` 0.3.2 (types match the wire).
- New `wire-shapes.test.ts`: mocks the SDK with wire-only shapes (exactly what the live API sends) so every tool is proven to read the right keys. On 0.4.2 all four fail.

## [0.4.2] - 2026-11-27

### Security
- Dependencies refreshed to clear all open advisories (`npm audit`: 0). Runtime: `@modelcontextprotocol/sdk` 1.32.2, `express` 5.3.0 (`proxy-addr` 2.0.8, `body-parser` 2.4.0, `qs` 6.17.1), `zod` 4.6.7, `viem` 2.58.8 (`ws` 8.21.0), `hono` 4.13.23, `fast-uri` 3.1.9. The minimum ranges in `package.json` are raised so installs can no longer resolve the vulnerable versions.
- The bundled `@clawfetch/sdk` now carries `@x402/*` 2.32.0 (was 2.4.0), which also drops the old `ajv`/`fast-uri` copy from `dist` (1.7 MB to 120 KB).
- Docker image now installs 0.4.2; it still pinned 0.4.0, the release without the HTTP bearer token.

## [0.4.1] - 2026-11-27

### Security
- HTTP transport: `/mcp` now requires `Authorization: Bearer <CLAWFETCH_AUTH_TOKEN>` whenever a token is configured, and the server refuses to start on a non-loopback `CLAWFETCH_HOST` without one. Before, the documented remote setup (`CLAWFETCH_HOST=0.0.0.0` + `CLAWFETCH_ALLOWED_HOSTS`) let anyone who could reach the port open a session and call paid tools, each paid from the operator wallet; the Host allowlist only names the server, it never identified the caller. Loopback binds without a token are unchanged. Reported privately by Aeon Security (2026-11-26); thank you.

## [0.4.0] - 2026-10-21

### Added
- `enrich_company` tool: company enrichment from a domain via `POST /company` ($0.02). Name, description, logo, social profiles, contact emails/phones, postal address, schema.org Organization, tech stack and key pages. The `clawfetch://pricing` resource lists the route.

### Changed
- The server starts without `CLAWFETCH_PRIVATE_KEY`. Tools, resources and prompts are listed so registry sandboxes (Glama, Smithery, Docker) can inspect it; calls return setup instructions until the key is set. Previously it exited on startup.

## [0.3.2] - 2026-09-18

### Fixed
- `check_domains` and `suggest_domains` now read the live API response shape. Previously they failed after a paid call.
- `suggest_domains` replaces the ignored `count` option with `maxCheck` (1-50 candidates checked) and reports checked/generated counts.
- Inconclusive WHOIS lookups show as unknown instead of taken.
- Domain tool prices corrected to $0.003. The `clawfetch://pricing` resource now matches the live price sheet and includes `/parse`.

### Removed
- The public hosted endpoint `mcp.clawfetch.ai` is retired. Run the MCP locally with your own funded wallet.

## [0.3.1] - 2026-08-06

### Changed
- Tool descriptions, prompts, resources and llms.txt updated to the live ClawFetch price sheet: `render_page` $0.005, `extract_data` $0.008, `parse_document` $0.005, `research_topic` $0.02, `check_domains`/`suggest_domains` $0.003. `fetch_url` and `list_extractors` unchanged at $0.001.

## [0.3.0] - 2026-08-05

### Added
- `parse_document` tool — parse office documents (docx, pptx, xlsx, pdf, odt, ods, odp, rtf, epub, csv, doc, ppt) into GitHub-Flavored Markdown via the ClawFetch `POST /parse` endpoint ($0.002). Accepts a document `url` or local file `path`, with optional `format` override. No OCR — scanned/image-only PDFs are rejected.

## [0.2.0] - 2026-03-30

### Added
- **4 MCP resources** for agent discovery and session monitoring:
  - `clawfetch://pricing` — endpoint pricing table with x402 payment flow details
  - `clawfetch://extractors` — live list of supported structured data extractors with domains and fields
  - `clawfetch://wallet` — wallet address, network, and balance link for x402 payments
  - `clawfetch://usage` — per-session request counts and estimated cost tracking
- **4 MCP prompt templates** for guided multi-tool workflows:
  - `research-topic` — multi-source research with fetch + extract follow-up ($0.013-$0.022)
  - `competitive-analysis` — company/product comparison with structured data ($0.02-$0.05)
  - `domain-hunting` — creative domain name discovery with availability checks ($0.004-$0.010)
  - `site-audit` — content quality, SEO, and technical analysis ($0.003-$0.006)
- 14 new tests (resources + prompts), **34 total** (all passing)

## [0.1.0] - 2026-03-30

### Added
- Initial release of the ClawFetch MCP server
- **9 MCP tools**: `fetch_url`, `render_page`, `extract_data`, `research_topic`, `check_domains`, `suggest_domains`, `list_extractors`, `health_check`, `wallet_info`
- **Dual transport**: stdio (default, for Claude Desktop / local clients) and HTTP (Streamable HTTP for remote access)
- Automatic x402 micropayments via bundled `@clawfetch/sdk` — USDC on Base, no API keys
- HTTP mode with Express server, per-session MCP transports, `/health` endpoint
- Modular tool architecture: 5 tool modules (fetch, research, domains, extract, utility)
- Configurable via environment variables: private key, base URL, transport, host, port, timeout, debug
- Global `npx`/`npm install -g` CLI entry point (`clawfetch-mcp`)
- 20 vitest tests: 7 unit tests + 13 integration tests via in-memory MCP transport
- llms.txt for AI agent discoverability
- MIT license

### Fixed
- Externalized `express` from ESM bundle to avoid CJS `require()` incompatibility in ESM output
- Removed duplicate shebang line from built output
