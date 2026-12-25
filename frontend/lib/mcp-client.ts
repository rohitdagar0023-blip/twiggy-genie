import { createMCPClient } from "@ai-sdk/mcp";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

function getTwiggyMcpUrl(): string {
  const base = (
    process.env.TWIGGY_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
  return (process.env.TWIGGY_MCP_URL || `${base}/mcp`).replace(/\/+$/, "");
}

export interface ConnectedTwiggyMCP {
  tools: Awaited<ReturnType<Awaited<ReturnType<typeof createMCPClient>>["tools"]>>;
  toolNames: string[];
  close: () => Promise<void>;
}

/**
 * Connect server-side to the authenticated remote Twiggy MCP Streamable HTTP endpoint
 * (/mcp) using the official MCP TypeScript SDK transport and discover tools dynamically.
 */
export async function connectTwiggyMCP(bearerToken: string): Promise<ConnectedTwiggyMCP> {
  const transport = new StreamableHTTPClientTransport(new URL(getTwiggyMcpUrl()), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  });

  const client = await createMCPClient({ transport });
  try {
    const tools = await client.tools();
    const toolNames = Object.keys(tools);
    return {
      tools,
      toolNames,
      close: () => client.close(),
    };
  } catch (err) {
    await client.close().catch(() => {});
    throw err;
  }
}
