import { normalizeToolName } from './opencode/tool-name';

export function normalizeToolLabelKey(name: string): string {
  const key = normalizeToolName(name).replace(/_+/g, '-');
  return /^[a-z0-9-]+$/.test(key) ? key : '';
}

export function toolClass(name: string): string {
  return labelClass(normalizeToolLabelKey(name));
}

function labelClass(label: string): string {
  switch (label) {
    case 'subagent': case 'task': return 'delegation.spawn';
    case 'question': return 'interaction.question';
    case 'thinking': case 'reasoning': return 'assistant.reasoning';
    case 'bash': case 'shell': case 'remote-bash': case 'remote-shell':
    case 'execute': case 'code': return 'tools.execute';
    case 'edit': case 'multiedit': case 'multi-edit': case 'write':
    case 'apply-patch': case 'patch': return 'tools.modify';
    case 'read': case 'list': case 'glob': case 'grep': case 'codesearch': return 'tools.read';
    case 'webfetch': case 'websearch': return 'tools.research';
    case 'todowrite': case 'todoread': return 'tools.planning';
    case 'generate-image': case 'generate-video': return 'tools.media';
    case 'openchamber-render': return 'interaction.rendered-page';
    case 'openchamber-secret': return 'interaction.secret';
    case 'skill': return 'tools.skill';
    default: return 'tools.other';
  }
}

function fallbackColor(key: string, neutral = 'var(--tools-description)'): string {
  const toolDefault = `var(--tools-label-default, ${neutral})`;
  switch (key.split('.')[0]) {
    case 'assistant':
      if (key === 'assistant.reasoning') return 'var(--tools-label-thinking, var(--tools-title))';
      return 'var(--surface-foreground)';
    case 'user': return 'var(--surface-foreground)';
    case 'delegation': return `var(--tools-label-subagent, var(--tools-label-task, ${toolDefault}))`;
    case 'interaction': return `var(--tools-label-question, ${toolDefault})`;
    case 'session': return 'var(--timeline-rail-system)';
    case 'tools': return toolDefault;
    default: return 'var(--surface-muted-foreground)';
  }
}

function hierarchy(key: string, fallback: string): string {
  let path = '--conversation';
  let color = fallback;
  for (const segment of key.split('.')) {
    path += `-${segment}`;
    color = `var(${path}, ${color})`;
  }
  return color;
}

export function conversationColor(key: string): string {
  return hierarchy(key, fallbackColor(key));
}

export function toolColor(name: string, neutral?: string): string {
  const label = normalizeToolLabelKey(name);
  const category = labelClass(label);
  const fallback = fallbackColor(category, neutral);
  if (!label) return hierarchy(category, fallback);
  return hierarchy(`${category}.${label}`, `var(--tools-label-${label}, ${fallback})`);
}
