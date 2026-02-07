/**
 * @file Dynamic UI App that renders LLM-generated HTML using MCP Apps SDK + React.
 */
import { useApp, type App } from "@modelcontextprotocol/ext-apps/react";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

function extractHtml(callToolResult: CallToolResult): string {
  const textContent = callToolResult.content?.find((c) => c.type === "text");
  return textContent?.text || "<p>No HTML generated</p>";
}

function DynamicUiApp() {
  const [toolResult, setToolResult] = useState<CallToolResult | null>(null);

  // `useApp` (1) creates an `App` instance, (2) calls `onAppCreated` to
  // register handlers, and (3) calls `connect()` on the `App` instance.
  const { app, error } = useApp({
    appInfo: { name: "Dynamic UI Generator", version: "1.0.0" },
    capabilities: {},
    onAppCreated: (app) => {
      app.ontoolresult = async (result) => {
        console.info("Received tool call result:", result);
        setToolResult(result);
      };

      app.onerror = console.error;
    },
  });

  if (error) return <div><strong>ERROR:</strong> {error.message}</div>;
  if (!app) return <div>Connecting...</div>;

  return <DynamicUiAppInner app={app} toolResult={toolResult} />;
}

interface DynamicUiAppInnerProps {
  app: App;
  toolResult: CallToolResult | null;
}

function DynamicUiAppInner({ app, toolResult }: DynamicUiAppInnerProps) {
  const [generatedHtml, setGeneratedHtml] = useState<string>("<p>Loading...</p>");

  useEffect(() => {
    if (toolResult) {
      const html = extractHtml(toolResult);
      setGeneratedHtml(html);
    }
  }, [toolResult]);

  return (
    <div style={{ width: "100%", height: "100vh", overflow: "auto" }}>
      <div dangerouslySetInnerHTML={{ __html: generatedHtml }} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DynamicUiApp />
  </StrictMode>,
);
