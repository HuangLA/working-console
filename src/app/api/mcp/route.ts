import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/api-guard";
import { recordAgentAudit } from "@/lib/console-service";
import { handleMcpRpc, isPlainRpcRequest } from "@/lib/mcp-handler";

function checkOriginAllowed(request: Request, authMode: string): boolean {
  if (authMode === "token") return true;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  // Note: MCP JSON-RPC sends POST even for read tools, so pass "read" here and let
  // handleMcpRpc enforce write-scope per individual tool call without duplicate audit logs.
  const guard = await requireApiAuth(request, "read", { skipAudit: true });
  if (!guard.ok) return guard.response;

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32003, message: "Forbidden origin" },
      },
      { status: 403 }
    );
  }

  const payload = (await request.json().catch(() => null)) as unknown;
  if (payload === null) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      },
      { status: 400 }
    );
  }

  const actor = guard.auth.actor || "mcp";
  const scope = guard.auth.scope;

  const logOutcome = (target: string | undefined, statusCode: number) => {
    if (guard.auth.mode === "token" && target) {
      recordAgentAudit({
        tokenId: guard.auth.tokenId ?? null,
        actor,
        method: "MCP",
        target,
        clientIp: guard.auth.clientIp,
        statusCode,
      });
    }
  };

  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Invalid Request: empty batch" },
        },
        { status: 400 }
      );
    }

    const responses: Record<string, unknown>[] = [];
    for (const item of payload) {
      if (!isPlainRpcRequest(item)) {
        responses.push({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Invalid Request" },
        });
        continue;
      }
      const outcome = handleMcpRpc(item, actor, scope);
      logOutcome(outcome.auditTarget, outcome.auditStatus);
      if (!outcome.isNotification && outcome.body) {
        responses.push(outcome.body);
      }
    }

    if (responses.length === 0) {
      return new NextResponse(null, { status: 202 });
    }
    return NextResponse.json(responses);
  }

  if (!isPlainRpcRequest(payload)) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid Request" },
      },
      { status: 400 }
    );
  }

  const outcome = handleMcpRpc(payload, actor, scope);
  logOutcome(outcome.auditTarget, outcome.auditStatus);

  if (outcome.isNotification || !outcome.body) {
    return new NextResponse(null, { status: 202 });
  }
  return NextResponse.json(outcome.body);
}

export async function GET(request: Request) {
  const guard = await requireApiAuth(request, "read");
  if (!guard.ok) return guard.response;

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  // Per MCP Streamable HTTP 2025-03-26 spec: return 405 when SSE GET stream is not offered
  const accept = request.headers.get("accept") || "";
  if (accept.includes("text/event-stream")) {
    return new NextResponse("SSE stream not supported on stateless endpoint", {
      status: 405,
      headers: { Allow: "POST, DELETE" },
    });
  }

  return NextResponse.json({
    ok: true,
    protocol: "mcp-streamable-http",
    endpoint: "/api/mcp",
    actor: guard.auth.actor,
    scope: guard.auth.scope,
  });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth(request, "read");
  if (!guard.ok) return guard.response;

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  return new NextResponse(null, { status: 200 });
}
