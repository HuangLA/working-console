import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/api-guard";
import { recordAgentAudit } from "@/lib/console-service";
import { handleMcpRpc, isPlainRpcRequest } from "@/lib/mcp-handler";
import { buildWwwAuthenticate, oauthCorsHeaders } from "@/lib/oauth";

function withMcpHeaders(request: Request, res: NextResponse): NextResponse {
  const cors = oauthCorsHeaders("GET, POST, DELETE, HEAD, OPTIONS");
  for (const [k, v] of Object.entries(cors)) {
    res.headers.set(k, v);
  }
  if (res.status === 401 && !res.headers.has("WWW-Authenticate")) {
    res.headers.set("WWW-Authenticate", buildWwwAuthenticate(request));
  }
  return res;
}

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
  if (!guard.ok) return withMcpHeaders(request, guard.response);

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return withMcpHeaders(
      request,
      NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32003, message: "Forbidden origin" },
        },
        { status: 403 }
      )
    );
  }

  const payload = (await request.json().catch(() => null)) as unknown;
  if (payload === null) {
    return withMcpHeaders(
      request,
      NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        },
        { status: 400 }
      )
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
      return withMcpHeaders(
        request,
        NextResponse.json(
          {
            jsonrpc: "2.0",
            id: null,
            error: { code: -32600, message: "Invalid Request: empty batch" },
          },
          { status: 400 }
        )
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
      return withMcpHeaders(request, new NextResponse(null, { status: 202 }));
    }
    return withMcpHeaders(request, NextResponse.json(responses));
  }

  if (!isPlainRpcRequest(payload)) {
    return withMcpHeaders(
      request,
      NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Invalid Request" },
        },
        { status: 400 }
      )
    );
  }

  const outcome = handleMcpRpc(payload, actor, scope);
  logOutcome(outcome.auditTarget, outcome.auditStatus);

  if (outcome.isNotification || !outcome.body) {
    return withMcpHeaders(request, new NextResponse(null, { status: 202 }));
  }
  return withMcpHeaders(request, NextResponse.json(outcome.body));
}

export async function GET(request: Request) {
  const guard = await requireApiAuth(request, "read");
  if (!guard.ok) return withMcpHeaders(request, guard.response);

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return withMcpHeaders(
      request,
      NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
    );
  }

  // Per MCP Streamable HTTP 2025-03-26 spec: return 405 when SSE GET stream is not offered
  const accept = request.headers.get("accept") || "";
  if (accept.includes("text/event-stream")) {
    return withMcpHeaders(
      request,
      new NextResponse("SSE stream not supported on stateless endpoint", {
        status: 405,
        headers: { Allow: "POST, DELETE" },
      })
    );
  }

  return withMcpHeaders(
    request,
    NextResponse.json({
      ok: true,
      protocol: "mcp-streamable-http",
      endpoint: "/api/mcp",
      actor: guard.auth.actor,
      scope: guard.auth.scope,
    })
  );
}

export async function HEAD(request: Request) {
  const guard = await requireApiAuth(request, "read", { skipAudit: true });
  if (!guard.ok) return withMcpHeaders(request, guard.response);

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return withMcpHeaders(request, new NextResponse(null, { status: 403 }));
  }

  return withMcpHeaders(request, new NextResponse(null, { status: 200 }));
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth(request, "read");
  if (!guard.ok) return withMcpHeaders(request, guard.response);

  if (!checkOriginAllowed(request, guard.auth.mode)) {
    return withMcpHeaders(
      request,
      NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
    );
  }

  return withMcpHeaders(request, new NextResponse(null, { status: 200 }));
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: oauthCorsHeaders("GET, POST, DELETE, HEAD, OPTIONS"),
  });
}
