import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

// Mock the ClawFetch SDK
vi.mock('@clawfetch/sdk', () => {
  class MockClawFetch {
    walletAddress = '0x1234567890abcdef1234567890abcdef12345678';

    // Shapes below are what @clawfetch/sdk >= 0.3.2 returns (wire fields +
    // SDK aliases). The old mocks described an API that never existed
    // (`content`, `summary`, `sources[]`) and hid empty tool output.
    async fetch(url: string, opts?: any) {
      return { url, title: 'Test Page', status: 200, contentType: 'text/html', text: '# Hello\nWorld', content: '# Hello\nWorld', length: 13, cached: false };
    }
    async render(url: string, opts?: any) {
      return { url, title: 'Rendered', description: '', text: '# JS Content', content: '# JS Content', cached: true };
    }
    async extract(url: string) {
      return { url, type: 'github-repo', extractor: 'github-repo', stars: 42000, language: 'TypeScript', data: { stars: 42000, language: 'TypeScript' }, cached: false };
    }
    async research(topic: string, opts?: any) {
      return {
        query: topic,
        topic,
        sources: 2,
        searchVia: 'duckduckgo',
        results: [
          { url: 'https://src1.com', title: 'Source One', text: 'First source' },
          { url: 'https://src2.com', title: 'Source Two', text: '' },
        ],
        cached: false,
      };
    }
    async domainsCheck(domains: string[]) {
      return { domains: domains.map(d => ({ domain: d, available: d === 'available.com' })) };
    }
    lastSuggestOpts: any;
    async domainsSuggest(query: string, opts?: any) {
      this.lastSuggestOpts = opts;
      return {
        query,
        generated: 12,
        checked: 3,
        suggestions: [
          { domain: `${query}.com`, available: true },
          { domain: `${query}.io`, available: false },
          { domain: `${query}.ai`, available: null, error: 'WHOIS timeout' },
        ],
      };
    }
    async extractors() {
      return [
        { name: 'github-repo', domains: ['github.com'], description: 'Extract GitHub repo data', fields: ['stars', 'forks', 'language'] },
        { name: 'npm-package', domains: ['npmjs.com'], description: 'Extract npm package info', fields: ['downloads', 'version'] },
      ];
    }
    async company(domain: string) {
      return {
        domain: 'vercel.com', url: 'https://vercel.com/', name: 'Vercel', description: 'Build the web', logo: 'https://vercel.com/logo.png',
        favicon: null, language: 'en',
        socials: { twitter: 'https://x.com/vercel', linkedin: null },
        emails: ['support@vercel.com'], phones: [], addresses: [{ streetAddress: '440 N Barranca Ave', addressLocality: 'Covina', addressRegion: 'CA', postalCode: '91723', addressCountry: 'US' }],
        organization: null, techStack: [{ name: 'Next.js', category: 'framework', evidence: 'x-powered-by' }],
        pages: { about: 'https://vercel.com/about', pricing: null },
        fetchedPages: ['https://vercel.com/'], fetchedAt: '2026-10-21T00:00:00.000Z',
      };
    }
    async parse(source: any, opts?: any) {
      return { markdown: '# Parsed Doc\n\n| a | b |', format: opts?.format ?? 'docx', chars: 24 };
    }
    async health() {
      return { status: 'ok', version: '1.0.0' };
    }
  }

  return { ClawFetch: MockClawFetch };
});

import { createServer } from '../server.js';

describe('MCP Tool Integration Tests', () => {
  let client: Client;

  beforeEach(async () => {
    const server = createServer({
      privateKey: '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`,
    });

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    client = new Client({ name: 'test-client', version: '1.0.0' });

    await Promise.all([
      client.connect(clientTransport),
      server.connect(serverTransport),
    ]);
  });

  it('lists all registered tools', async () => {
    const { tools } = await client.listTools();
    const toolNames = tools.map(t => t.name).sort();

    expect(toolNames).toEqual([
      'check_domains',
      'enrich_company',
      'extract_data',
      'fetch_url',
      'health_check',
      'list_extractors',
      'parse_document',
      'render_page',
      'research_topic',
      'suggest_domains',
      'wallet_info',
    ]);
  });

  it('fetch_url returns content with title', async () => {
    const result = await client.callTool({ name: 'fetch_url', arguments: { url: 'https://example.com' } });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('# Test Page');
    expect(text).toContain('# Hello\nWorld');
    expect(result.isError).toBeFalsy();
  });

  it('render_page returns cached result marker', async () => {
    const result = await client.callTool({ name: 'render_page', arguments: { url: 'https://spa.example.com' } });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('# Rendered');
    expect(text).toContain('[cached result]');
  });

  it('research_topic renders the ranked results and the source count', async () => {
    const result = await client.callTool({ name: 'research_topic', arguments: { topic: 'AI agents' } });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('## Research: AI agents');
    expect(text).toContain('2 result(s) from 2 source(s) via duckduckgo');
    expect(text).toContain('### 1. [Source One](https://src1.com)');
    expect(text).toContain('First source');
    expect(text).toContain('### 2. [Source Two](https://src2.com)');
    expect(result.isError).toBeFalsy();
  });

  it('parse_document returns markdown from a URL', async () => {
    const result = await client.callTool({ name: 'parse_document', arguments: { url: 'https://example.com/report.docx' } });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('Parsed Document (docx, 24 chars)');
    expect(text).toContain('# Parsed Doc');
    expect(result.isError).toBeFalsy();
  });

  it('enrich_company renders the company profile', async () => {
    const result = await client.callTool({ name: 'enrich_company', arguments: { domain: 'vercel.com' } });
    const text = (result.content as any[])[0].text;
    expect(result.isError).toBeFalsy();
    expect(text).toContain('## Vercel');
    expect(text).toContain('twitter: https://x.com/vercel');
    expect(text).not.toContain('linkedin');
    expect(text).toContain('support@vercel.com');
    expect(text).toContain('Next.js (framework)');
    expect(text).toContain('Covina, CA, 91723, US');
    expect(text).toContain('about: https://vercel.com/about');
  });

  it('parse_document errors without url or path', async () => {
    const result = await client.callTool({ name: 'parse_document', arguments: {} });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('provide either "url" or "path"');
    expect(result.isError).toBe(true);
  });

  it('extract_data returns structured JSON', async () => {
    const result = await client.callTool({ name: 'extract_data', arguments: { url: 'https://github.com/test/repo' } });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('github-repo');
    expect(text).toContain('42000');
    expect(text).toContain('TypeScript');
  });

  it('list_extractors shows available extractors', async () => {
    const result = await client.callTool({ name: 'list_extractors', arguments: {} });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('github-repo');
    expect(text).toContain('npm-package');
    expect(text).toContain('npmjs.com');
  });

  it('check_domains shows availability status', async () => {
    const result = await client.callTool({
      name: 'check_domains',
      arguments: { domains: ['available.com', 'taken.com'] },
    });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('✅');
    expect(text).toContain('❌');
    expect(text).toContain('available.com');
    expect(text).toContain('taken.com');
  });

  it('suggest_domains generates suggestions', async () => {
    const result = await client.callTool({
      name: 'suggest_domains',
      arguments: { query: 'myproject' },
    });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('myproject.com');
    expect(text).toContain('myproject.io');
    expect(text).toContain('✅');
    expect(text).toContain('❌');
  });

  it('suggest_domains passes maxCheck and reports unknown availability honestly', async () => {
    const result = await client.callTool({
      name: 'suggest_domains',
      arguments: { query: 'myproject', tlds: ['.com'], maxCheck: 3 },
    });
    const text = (result.content as any[])[0].text;
    expect(text).toContain('Checked 3 of 12 generated candidates');
    expect(text).toContain('❔ myproject.ai — unknown (WHOIS timeout)');
    expect(result.isError).toBeFalsy();
    const { tools } = await client.listTools();
    const schema = tools.find(t => t.name === 'suggest_domains')!.inputSchema as any;
    expect(Object.keys(schema.properties)).toEqual(['query', 'tlds', 'maxCheck']);
  });

  it('health_check returns API status', async () => {
    const result = await client.callTool({ name: 'health_check', arguments: {} });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('ok');
    expect(text).toContain('1.0.0');
  });

  it('wallet_info returns wallet address', async () => {
    const result = await client.callTool({ name: 'wallet_info', arguments: {} });
    const text = (result.content as any[])[0].text;

    expect(text).toContain('0x1234567890abcdef1234567890abcdef12345678');
    expect(text).toContain('Base');
    expect(text).toContain('basescan.org');
  });

  it('fetch_url with maxChars parameter', async () => {
    const result = await client.callTool({
      name: 'fetch_url',
      arguments: { url: 'https://example.com', maxChars: 500 },
    });
    expect(result.isError).toBeFalsy();
  });

  it('render_page with waitFor parameter', async () => {
    const result = await client.callTool({
      name: 'render_page',
      arguments: { url: 'https://spa.com', waitFor: '.main-content' },
    });
    expect(result.isError).toBeFalsy();
  });

  it('research_topic with all options', async () => {
    const result = await client.callTool({
      name: 'research_topic',
      arguments: { topic: 'blockchain', sources: 3, depth: 'deep' },
    });
    expect(result.isError).toBeFalsy();
  });
});
