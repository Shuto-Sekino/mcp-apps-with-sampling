import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CreateMessageResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { RequestHandlerExtra } from "@modelcontextprotocol/sdk/shared/protocol.js";
import { z } from "zod";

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
