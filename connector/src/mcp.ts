import { instructions, runTool, toolList, type ToolDeps } from './tools';

/**
 * The part of the Model Context Protocol that a server with only tools needs.
 * The official SDK does it too, but preparing it for every request takes more
 * than the 10 ms of processor time that Cloudflare's free plan allows.
 */
export const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];

interface Message {
  jsonrpc?: unknown;
  id?: string | number;
  method?: unknown;
  params?: Record<string, unknown>;
}

const failure = (id: Message['id'] | null, code: number, message: string) =>
  Response.json(
    { jsonrpc: '2.0', id, error: { code, message } },
    { status: id === null ? 400 : 200 }
  );

/** Each request stands on its own: nothing is remembered between them. */
export async function handleMcp(
  request: Request,
  deps: ToolDeps
): Promise<Response> {
  // Without sessions there is nothing to listen to or to end
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });

  const message = (await request.json().catch(() => null)) as Message | null;
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string')
    return failure(null, -32600, 'Send one JSON-RPC request');
  const { id, method, params = {} } = message;
  if (id === undefined) return new Response(null, { status: 202 });
  const reply = (result: object) =>
    Response.json({ jsonrpc: '2.0', id, result });

  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion:
          PROTOCOLS.find((version) => version === params.protocolVersion) ??
          PROTOCOLS[0],
        capabilities: { tools: {} },
        serverInfo: {
          name: 'astro-focus-kit',
          title: 'Astro Focus Kit',
          version: '1.0.0',
        },
        instructions: instructions(deps.timeZone, deps.now()),
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: toolList() });
    case 'tools/call': {
      const result = await runTool(deps, String(params.name), params.arguments);
      return result
        ? reply(result)
        : failure(id, -32602, `There is no tool called ${params.name}`);
    }
    default:
      return failure(id, -32601, `Unknown method ${method}`);
  }
}
