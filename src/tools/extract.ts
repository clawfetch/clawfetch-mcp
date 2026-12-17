import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ClawFetch } from '@clawfetch/sdk';

export function registerExtractTools(server: McpServer, client: ClawFetch) {
  server.tool(
    'extract_data',
    'Extract structured data from a URL using a specialized extractor. Supports 17+ site types including GitHub repos/profiles, npm packages, Twitter/X profiles, LinkedIn, YouTube, Product Hunt, Hacker News, Reddit, and more. Cost: $0.008 per request.',
    {
      url: z.string().url().describe('The URL to extract data from (e.g., "https://github.com/openai/openai-python", "https://www.npmjs.com/package/express")'),
      type: z.string().optional().describe('Optional extractor override (e.g. "github", "coingecko"). Auto-detected from the URL when omitted.'),
    },
    async ({ url, type }) => {
      try {
        const result = await client.extract(url, { type });
        // Wire shape is flat: { type, url?, ...fields }. SDK >= 0.3.2 adds
        // `extractor` (alias) and `data` (fields only); fall back to the flat
        // fields so the JSON block is never empty (0.4.2 printed `{}`).
        const used = result.type ?? result.extractor ?? type ?? 'auto';
        const { type: _t, extractor: _e, data: _d, url: _u, cached: _c, ...flat } = result;
        const fields = result.data && Object.keys(result.data).length > 0 ? result.data : flat;
        const parts: string[] = [
          `## Extracted Data (${used})\n`,
          `**Source:** ${result.url ?? url}\n`,
          '```json',
          JSON.stringify(fields, null, 2),
          '```',
        ];
        if (result.cached) parts.push('\n_[cached result]_');
        return { content: [{ type: 'text' as const, text: parts.join('\n') }] };
      } catch (err) {
        return { content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }], isError: true };
      }
    },
  );

  server.tool(
    'list_extractors',
    'List all available structured data extractors with their supported domains and fields. Use this to discover what sites ClawFetch can extract typed data from. Cost: $0.001.',
    {},
    async () => {
      try {
        const extractors = await client.extractors();
        const lines: string[] = ['## Available Extractors\n'];
        for (const ext of extractors) {
          lines.push(`### ${ext.name}`);
          lines.push(`${ext.description}`);
          lines.push(`**Domains:** ${ext.domains.join(', ')}`);
          lines.push(`**Fields:** ${ext.fields.join(', ')}`);
          lines.push('');
        }
        return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
      } catch (err) {
        return { content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }], isError: true };
      }
    },
  );
}
