// The ONLY Gemini-specific glue between MCP and the model.
// Switching LLM providers means rewriting this file, not the MCP servers or the runner logic.

// MCP tool (JSON Schema input) → Gemini FunctionDeclaration.
export function toFunctionDeclarations(mcpTools) {
  return mcpTools.map((tool) => {
    const { $schema: _schemaUri, ...parameters } = tool.inputSchema ?? { type: 'object', properties: {} };
    return { name: tool.name, description: tool.description, parametersJsonSchema: parameters };
  });
}

// Gemini response → list of { id, name, args }.
export function getFunctionCalls(response) {
  return (response.functionCalls ?? []).map((call) => ({ id: call.id, name: call.name, args: call.args ?? {} }));
}

// The model turn must be echoed back unchanged (it may carry thought signatures).
export function getModelContent(response) {
  return response.candidates?.[0]?.content ?? { role: 'model', parts: [] };
}

export function getFinalText(response) {
  return (response.text ?? '').trim();
}

// Tool outputs for one model turn → a single user turn of functionResponse parts.
export function toFunctionResponseContent(results) {
  return {
    role: 'user',
    parts: results.map(({ call, output }) => ({
      functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: { output } },
    })),
  };
}

export function buildToolConfig(declarations) {
  return {
    tools: [{ functionDeclarations: declarations }],
    toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
  };
}
