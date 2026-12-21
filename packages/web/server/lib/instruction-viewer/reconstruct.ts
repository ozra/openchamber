import type { OpenCodeClient } from '@opencode/client';
import { z } from 'zod';
import { isOpenCodeOlderThan, isSupportedOpenCodeVersion } from '../opencode/compatibility.js';
import type { Query } from '../shared/http-contracts.js';
import { sensitiveInstruction } from './reader.js';
import * as legacy from './templates-2.4.2.js';
import { guidance, templates } from './templates-2.6.3.js';

const selection = z.object({
  agent: z.string().regex(/^[\w@-][\w@./ -]{0,255}$/).refine(id => !id.split('/').includes('..')),
  provider: z.string().min(1).max(256),
  model: z.string().min(1).max(512),
});
const agentSchema = z.object({
  id: z.string(),
  system: z.string().optional(),
  protected: z.boolean().optional(),
  permissions: z.array(z.object({ action: z.string(), resource: z.string(), effect: z.enum(['allow', 'ask', 'deny']) })),
});
const modelSchema = z.object({
  id: z.string().min(1), modelID: z.string().min(1), name: z.string().min(1), family: z.string().optional(),
});

function openAI(id: string) {
  if (!id.includes('gpt')) return;
  if (['gpt-6.2', 'gpt-6-2', 'gpt-62', 'gpt-latest', 'gpt-sol-latest', 'gpt-astra-latest', 'gpt-terra-latest']
    .some(prefix => id.includes(prefix))) return 'gpt-6.2';
  return id.includes('astra') ? 'gpt-astra' : 'gpt';
}

function usesAstra63(id: string) {
  if (id.includes('gpt-astra-latest')) return true;
  const match = id.match(/gpt-(\d)(?:[.-]?(\d+))?-astra\b/);
  return match && (Number(match[1]) > 6 || (match[1] === '6' && Number(match[2]) >= 3));
}

function legacyFamily(id: string) {
  if (id.includes('muse')) return 'meta';
  if (id.includes('trinity')) return 'trinity';
  if (id.includes('kimi')) return 'kimi';
  if (id.includes('claude')) return 'anthropic';
  return openAI(id);
}

function providerPrompt(model: z.infer<typeof modelSchema>, current: boolean) {
  const id = model.id.toLowerCase();
  if (!current) {
    const source = legacyFamily(id);
    if (!source) return;
    const text = source === 'anthropic' ? `${legacy.templates.system}\n\n${legacy.templates.anthropic}` : legacy.templates[source];
    return { source, text: text.replaceAll('{{MODEL_NAME}}', () => model.name) };
  }

  let source: keyof typeof templates = usesAstra63(id) ? 'gpt-astra-6.3' : openAI(id) ?? 'system';
  let text = templates[source];
  if (id.includes('claude')) {
    source = 'anthropic';
    text += `\n\n${templates.anthropic}`;
  }
  if (id.includes('trinity')) {
    source = 'trinity';
    text = templates.trinity;
  }
  if (id.includes('muse')) {
    source = 'meta';
    if (id.includes('muse-ember')) {
      source = 'meta-ember';
      text = text.replace(/\n+/, () => `\n\n${templates['meta-ember']}\n\n`);
    }
    text += `\n\n${templates.meta}`;
  }
  if (model.family ? model.family.toLowerCase().startsWith('kimi') : `${id} ${model.name.toLowerCase()}`.includes('kimi')) {
    source = 'kimi';
    text += `\n\n${templates.kimi}`;
  }
  if (source !== 'system') return { source, text };
}

export async function reconstruct(client: Pick<OpenCodeClient, 'server' | 'agent' | 'model'>, query: Query) {
  const pick = selection.safeParse(query).data;
  if (!pick) return { source: 'unavailable' };
  const options = { signal: AbortSignal.timeout(5000) };
  const { version } = await client.server.info(options);
  if (!isSupportedOpenCodeVersion(version)) return { source: 'unsupported' };
  const agent = agentSchema.safeParse((await client.agent.get({ agentID: pick.agent }, options)).data).data;
  if (!agent) return { source: 'unsupported' };
  if (agent.id !== pick.agent) return { source: 'unavailable' };
  if (agent.protected || (agent.system && sensitiveInstruction(agent.system))) return { source: 'protected' };
  if (agent.system) return { source: 'agent', text: agent.system };

  const models = await client.model.list(undefined, options);
  if (!Array.isArray(models.data)) return { source: 'unsupported' };
  const selected = models.data.find(item => item?.providerID === pick.provider && item.id === pick.model);
  if (!selected || isOpenCodeOlderThan(version, '2.4.2')) return { source: 'missing' };
  const model = modelSchema.safeParse(selected).data;
  if (!model) return { source: 'unsupported' };
  const current = !isOpenCodeOlderThan(version, '2.6.3');
  const prompt = providerPrompt(model, current);
  if (!prompt) return { source: 'missing' };

  const ids = [model.id.toLowerCase(), model.modelID.toLowerCase()];
  const patch = ids.some(name => name.includes('gpt-')) && !ids.some(name => name.includes('oss') || name.includes('gpt-4'));
  const allowed = (action: string) => agent.permissions.findLast(rule =>
    (rule.action === action || rule.action === '*') && rule.resource === '*')?.effect !== 'deny';
  const tools = [
    ...(allowed('shell') ? [guidance.shell] : []),
    ...(!patch && allowed('edit') ? [guidance.write, guidance.edit] : []),
    ...(current && allowed('question') ? [guidance.question] : []),
  ];
  const text = prompt.text.replace('${OPENCODE_TOOL_GUIDANCE}', tools.join('\n'));
  return sensitiveInstruction(text) ? { source: 'protected' } : {
    source: prompt.source, templateVersion: current ? '2.6.3' : '2.4.2', text,
  };
}
