import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import {
  isInitializeRequest,
} from "@modelcontextprotocol/sdk/types.js";
import { randomUUID } from "crypto";
import { createServer } from "./server.js";

const PORT = process.env.PORT || 3001;

// Map to store transports and their associated servers by session ID
const sessions: {
  [sessionId: string]: {
    transport: StreamableHTTPServerTransport;
    server: McpServer;
  };
} = {};

// Create an Express application
const app = express();

// Use JSON middleware to parse request bodies
app.use(express.json());

app.post("/mcp", async (req, res) => {
  console.log("📩 [MCP] POST /mcp", { headers: req.headers, body: req.body });
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  let transport: StreamableHTTPServerTransport;
  let server: McpServer;

  if (sessionId && sessions[sessionId]) {
    // ♻️ Reusing existing session
    console.log(
      "♻️ [MCP] MCP request received for existing session:",
      sessionId
    );

    transport = sessions[sessionId].transport;
    server = sessions[sessionId].server;
  } else if (!sessionId && isInitializeRequest(req.body)) {
    // 🚀 New session initialization
    console.log("🚀 [MCP] New MCP initialization request received:", req.body);
    console.log("🧑‍💻 [MCP] Client capabilities:", req.body.params.capabilities);
    console.log("🔢 [MCP] Protocol version:", req.body.params.protocolVersion);
    console.log("🏷️ [MCP] Client info:", req.body.params.clientInfo);

    server = createServer();

    // 🛠️ Register translate tool
    console.log("🛠️ [MCP] Registering translate tool...");

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sessionId) => {
        sessions[sessionId] = { transport, server };
        console.log(`🔗 [MCP] Session initialized: ${sessionId}`);
      },
    });

    transport.onclose = () => {
      if (transport.sessionId) {
        console.log(`❌ [MCP] Session closed: ${transport.sessionId}`);
        delete sessions[transport.sessionId];
      }
    };

    // 🔌 Connect server to transport
    console.log("🔌 [MCP] Connecting server to transport...");
    await server.connect(transport);
  } else {
    // ⚠️ Invalid request
    console.warn("⚠️ [MCP] Invalid request: No valid session ID provided");
    res.status(400).json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Bad Request: No valid session ID provided",
      },
      id: null,
    });
    return;
  }

  // 📦 Handle the request
  console.log("📦 [MCP] Handling MCP request...");
  await transport.handleRequest(req, res, req.body);
  console.log("✅ [MCP] MCP request handled.");
});

const handleSessionRequest = async (
  req: express.Request,
  res: express.Response
) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  console.log(`🔎 [MCP] ${req.method} /mcp with sessionId:`, sessionId);
  if (!sessionId || !sessions[sessionId]) {
    console.warn("⚠️ [MCP] Invalid or missing session ID");
    res.status(400).send("Invalid or missing session ID");
    return;
  }

  const transport = sessions[sessionId].transport;
  // 🔄 Handling session request
  console.log(`🔄 [MCP] Handling ${req.method} for sessionId: ${sessionId}`);
  await transport.handleRequest(req, res);
  console.log(`✅ [MCP] ${req.method} /mcp handled for sessionId:`, sessionId);
};

// Handle GET requests for server-to-client notifications via SSE
app.get("/mcp", handleSessionRequest);

// Handle DELETE requests for session termination
app.delete("/mcp", handleSessionRequest);

// Listen on the specified port
app.listen(PORT, () => {
  console.log(`🚀 Server is running on port http://localhost:${PORT}/mcp`);
});
