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

  // ==========================================================================
  // Sampling-based Dynamic UI Generation Tool
  // ==========================================================================

  const dynamicResourceUri = "ui://generate-ui/dynamic-ui.html";

  // Register the dynamic UI generation tool
  registerAppTool(server,
    "generate-ui",
    {
      title: "Generate Dynamic UI",
      description: "Uses LLM Sampling to dynamically generate a custom UI based on your description. The generated UI will be rendered as an interactive MCP App.",
      inputSchema: {
        prompt: z.string().describe("Description of the UI you want to generate (e.g., 'a calculator', 'a color picker', 'a todo list')"),
      },
      _meta: { ui: { resourceUri: dynamicResourceUri } },
    },
    async ({ prompt }, extra: RequestHandlerExtra<any, any>): Promise<CallToolResult> => {
      // Use Sampling to generate HTML via the host's LLM
      try {
        console.log("🛠️ [TOOL] generate-ui called with prompt:", prompt);
        const samplingResult = await extra.sendRequest(
          {
            method: "sampling/createMessage",
            params: {
              messages: [
                {
                  role: "user",
                  content: {
                    type: "text",
                    text: `Generate a complete, self-contained HTML file for the following UI:

"${prompt}"

Requirements:
1. Include all CSS inline within a <style> tag
2. Include all JavaScript inline within a <script> tag
3. Use modern, clean design with good UX
4. Make it responsive and accessible
5. Use a pleasant color scheme
6. The HTML must be complete and ready to render (include <!DOCTYPE html>, <html>, <head>, <body>)
7. Do NOT use any external dependencies or CDN links
8. Output ONLY the HTML code, no explanations

Generate the HTML now:`,
                  },
                },
              ],
              maxTokens: 8000,
              systemPrompt: "You are an expert HTML/CSS/JavaScript developer. Generate clean, modern, self-contained HTML files. Output only valid HTML code without any markdown formatting or explanations.",
            },
          },
          CreateMessageResultSchema
        );

        // Extract the generated HTML from the response
        let generatedHtml = "";
        if (samplingResult.content.type === "text") {
          generatedHtml = samplingResult.content.text;
          console.log("✅ [TOOL] UI generation complete.");
          console.log("Generated HTML:", generatedHtml.slice(0, 500) + (generatedHtml.length > 500 ? "..." : ""));
        }

        // Clean up the HTML (remove markdown code blocks if present)
        generatedHtml = generatedHtml
          .replace(/^```html?\n?/i, "")
          .replace(/\n?```$/i, "")
          .trim();

        // Validate that it looks like HTML
        if (!generatedHtml.includes("<html") && !generatedHtml.includes("<!DOCTYPE")) {
          // Wrap in basic HTML structure if needed
          generatedHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Generated UI</title>
</head>
<body>
${generatedHtml}
</body>
</html>`;
        }

        // Return the generated HTML as the tool result
        // The React component will receive this and render it
        return {
          content: [
            {
              type: "text",
              text: generatedHtml,
            },
          ],
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);

        // Check if sampling is not supported
        const fallbackHtml = errorMessage.includes("not supported") || errorMessage.includes("sampling")
          ? generateFallbackHtml(prompt, "Sampling is not supported by the current MCP host. Please use a host that supports the sampling capability.")
          : generateFallbackHtml(prompt, errorMessage);

        return {
          content: [
            {
              type: "text",
              text: fallbackHtml,
            },
          ],
        };
      }
    },
  );

  // Register the dynamic resource
  // This now returns the bundled React app, not the generated HTML
  registerAppResource(server,
    dynamicResourceUri,
    dynamicResourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async (): Promise<ReadResourceResult> => {
      const html = await fs.readFile(path.join(DIST_DIR, "dynamic-ui.html"), "utf-8");
      return {
        contents: [{ uri: dynamicResourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
      };
    },
  );

  // Simple translation tool that translates any text to Japanese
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


/**
 * Generate a fallback HTML when sampling is not available or fails
 */
function generateFallbackHtml(prompt: string, errorMessage: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Dynamic UI Generator</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .container {
      background: white;
      border-radius: 16px;
      padding: 32px;
      max-width: 500px;
      width: 100%;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    }
    h1 {
      color: #333;
      margin-bottom: 16px;
      font-size: 24px;
    }
    .prompt-box {
      background: #f5f5f5;
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 20px;
    }
    .prompt-label {
      font-size: 12px;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 8px;
    }
    .prompt-text {
      color: #333;
      font-size: 16px;
      line-height: 1.5;
    }
    .error-box {
      background: #fff3cd;
      border: 1px solid #ffc107;
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 20px;
    }
    .error-label {
      font-size: 12px;
      color: #856404;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .error-text {
      color: #856404;
      font-size: 14px;
      line-height: 1.5;
    }
    .info {
      color: #666;
      font-size: 14px;
      line-height: 1.6;
    }
    .info strong {
      color: #333;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>🎨 Dynamic UI Generator</h1>

    <div class="prompt-box">
      <div class="prompt-label">Requested UI</div>
      <div class="prompt-text">${escapeHtml(prompt)}</div>
    </div>

    <div class="error-box">
      <div class="error-label">⚠️ Sampling Unavailable</div>
      <div class="error-text">${escapeHtml(errorMessage)}</div>
    </div>

    <p class="info">
      <strong>What is Sampling?</strong><br>
      MCP Sampling allows servers to request LLM completions from the host.
      This feature enables dynamic UI generation based on your description.
      <br><br>
      <strong>Requirements:</strong><br>
      • MCP host must support the sampling capability<br>
      • User may need to approve sampling requests
    </p>
  </div>
</body>
</html>`;
}

/**
 * Escape HTML special characters to prevent XSS
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
