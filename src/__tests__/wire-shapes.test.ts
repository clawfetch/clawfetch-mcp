import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

/**
 * Wire-shape regression: the SDK passes api.clawfetch.ai responses through
 * (0.3.1 did so verbatim; 0.3.2 adds aliases). These mocks return ONLY the
 * wire fields, exactly what the live API sends, so the tools are proven to
 * read the right keys without leaning on the SDK's aliases.
 *
 * 0.4.2 against the real API: fetch_url -> title only, render_page -> title
 * only, extract_data -> empty JSON block, research_topic -> thrown
 * "result.sources is not iterable". All after the buyer had paid.
 */
vi.mock('@clawfetch/sdk', () => {
  class WireOnlyClawFetch {
    walletAddress = '0x1234567890abcdef1234567890abcdef12345678';
    async fetch(url: string) {
      return { url, title: 'Example Domain', status: 200, contentType: 'text/html; charset=UTF-8', text: 'This domain is for use in illustrative examples.', length: 48 };
    }
    async render(url: string) {
      return { url, title: 'Example Domain', description: '', text: 'Rendered body text.' };
    }
    async extract(url: string) {
      return { type: 'github', url, name: 'express', stars: '67.2k', language: 'JavaScript' };
    }
    async research(topic: string) {
      return {
        query: topic,
        sources: 1,
        searchVia: 'duckduckgo',
        results: [{ title: 'x402', url: 'https://x402.org', text: 'HTTP-native payments.' }],
      };
    }
  }
  return { ClawFetch: WireOnlyClawFetch };
});

import { createServer } from '../server.js';

describe('tools read the wire fields the API really sends', () => {
  let client: Client;

  beforeEach(async () => {
    const server = createServer({ privateKey: ('0x' + '1'.repeat(64)) as `0x${string}` });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'wire-test', version: '1.0.0' });
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  });

  const textOf = (r: any) => (r.content as any[])[0].text as string;

  it('fetch_url delivers the page body, not just the title', async () => {
    const r = await client.callTool({ name: 'fetch_url', arguments: { url: 'https://example.com' } });
    expect(r.isError).toBeFalsy();
    expect(textOf(r)).toContain('# Example Domain');
    expect(textOf(r)).toContain('This domain is for use in illustrative examples.');
    expect(textOf(r)).not.toContain('undefined');
  });

  it('render_page delivers the rendered body', async () => {
    const r = await client.callTool({ name: 'render_page', arguments: { url: 'https://example.com' } });
    expect(r.isError).toBeFalsy();
    expect(textOf(r)).toContain('Rendered body text.');
    expect(textOf(r)).not.toContain('undefined');
  });

  it('extract_data prints the extracted fields, never an empty JSON block', async () => {
    const r = await client.callTool({ name: 'extract_data', arguments: { url: 'https://github.com/expressjs/express' } });
    expect(r.isError).toBeFalsy();
    const t = textOf(r);
    expect(t).toContain('## Extracted Data (github)');
    expect(t).toContain('"stars": "67.2k"');
    expect(t).toContain('"language": "JavaScript"');
    expect(t).not.toMatch(/```json\s*\n\s*```/);
    expect(t).not.toMatch(/```json\s*\n\{\}\s*\n```/);
  });

  it('research_topic renders results and never throws on the wire shape', async () => {
    const r = await client.callTool({ name: 'research_topic', arguments: { topic: 'x402' } });
    expect(r.isError).toBeFalsy();
    const t = textOf(r);
    expect(t).toContain('## Research: x402');
    expect(t).toContain('[x402](https://x402.org)');
    expect(t).toContain('HTTP-native payments.');
  });
});
