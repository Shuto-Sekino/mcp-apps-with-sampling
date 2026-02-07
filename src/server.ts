import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CreateMessageResultSchema, ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";
import type { RequestHandlerExtra } from "@modelcontextprotocol/sdk/shared/protocol.js";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

// Works both from source (server.ts) and compiled (dist/server.js)
const DIST_DIR = import.meta.filename.endsWith(".ts")
  ? path.join(import.meta.dirname, "dist")
  : import.meta.dirname;

export function createServer(): McpServer {
  const server = new McpServer(
    {
      name: "mcp-sampling-tools",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Two-part registration: tool + resource, tied together by the resource URI.
  const resourceUri = "ui://get-time/mcp-app.html";

  // Register a tool with UI metadata. When the host calls this tool, it reads
  // `_meta.ui.resourceUri` to know which resource to fetch and render as an
  // interactive UI.
  registerAppTool(server,
    "get-time",
    {
      title: "Get Time",
      description: "Returns the current server time as an ISO 8601 string.",
      inputSchema: {},
      _meta: { ui: { resourceUri } }, // Links this tool to its UI resource
    },
    async (): Promise<CallToolResult> => {
      const time = new Date().toISOString();
      return { content: [{ type: "text", text: time }] };
    },
  );

  // Register the resource, which returns the bundled HTML/JavaScript for the UI.
  registerAppResource(server,
    resourceUri,
    resourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async (): Promise<ReadResourceResult> => {
      const html = await fs.readFile(path.join(DIST_DIR, "mcp-app.html"), "utf-8");
      return {
        contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
      };
    },
  );

  server.registerTool(
    "translate",
    {
      description: "どんな言語でも、日本語に翻訳します。",
      inputSchema: {
        text: z.string().describe("Text to translate"),
      },
    },
    async function (
      { text },
      extra: RequestHandlerExtra<any, any>
    ): Promise<CallToolResult> {
      // 🛠️ Tool handler called
      console.log("🛠️ [TOOL] Context received in translate tool:", extra);
      console.log("📝 [TOOL] translate called with text:", text);

      const result = await extra.sendRequest(
        {
          method: "sampling/createMessage",
          params: {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: `Please translate the following text to Japanese:\n\n${text}`,
                },
              },
            ],
            maxTokens: 500,
            modelPreferences: {
              costPriority: 0.5, // Balance cost and performance
              intelligencePriority: 0.5, // Balance intelligence and performance
              speedPriority: 0.5, // Prioritize speed
            },
          },
        },
        CreateMessageResultSchema
      );
      const completion = result.content.type === "text" ? result.content.text : "";

      // Show the information related with the LLM call
      console.log(`🧠 LLM used for the client: ${result.model}`);
      console.log("✅ [TOOL] Translation complete:", completion);

      return {
        content: [
          {
            type: "text",
            text: completion as string,
          },
        ],
      };
    }
  );

  return server;
}
