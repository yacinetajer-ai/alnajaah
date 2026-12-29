import { adminTools } from './tools/admin.js';
import { commsTools } from './tools/comms.js';
import { examTools } from './tools/exams.js';
import { generalTools } from './tools/general.js';
import { learningTools } from './tools/learning.js';
import { lessonTools } from './tools/lessons.js';
import { mapError, toolError } from './utils.js';

export const ALL_TOOLS = [
  ...generalTools,
  ...lessonTools,
  ...examTools,
  ...userToolsImport(),
  ...learningTools,
  ...commsTools,
  ...adminTools,
];

import { userTools } from './tools/users.js';

function userToolsImport() {
  return userTools;
}

const TOOL_MAP = new Map(ALL_TOOLS.map((t) => [t.name, t]));

export function listToolDefinitions() {
  return ALL_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
}

export async function callTool(ctx, name, args) {
  const tool = TOOL_MAP.get(String(name || ''));
  if (!tool) {
    return toolError(`الأداة "${name}" غير معروفة.`, 'tool_not_found');
  }
  try {
    return await tool.handler(ctx, args || {});
  } catch (err) {
    return mapError(err);
  }
}
