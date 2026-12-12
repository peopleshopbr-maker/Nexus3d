export interface ExecutedToolResult {
  response: Record<string, unknown>;
  receiptId?: string;
  changedIds?: string[];
  summary: string;
  error?: string;
}

export interface AgentContextCallbacks {
  askUser: (question: string, options: string[]) => Promise<string>;
}

// 50ms execution gate so React commits PLANNING pill before running tool
export function executionGateDelay(ms = 50): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
