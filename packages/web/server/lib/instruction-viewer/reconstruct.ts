import type { OpenCodeClient } from '@opencode/client';
import { z } from 'zod';
import type { Query } from '../shared/http-contracts.js';
import { sensitiveInstruction } from './reader.js';
import { guidance, templates } from './templates-2.4.2.js';

const selection = z.object({
  agent: z.string().regex(/^[\w@-][\w@./ -]{0,255}$/).refine(id => !id.split('/').includes('..')),
  provider: z.string().min(1).max(256),
  model: z.string().min(1).max(512),
});
const agentSchema = z.object({
  id: z.string(),
  system: z.string().optional(),
  protected: z.boolean().optional(),
  permissions: z.array(z.object({ action: z.string(), resource: z.string(), effect: z.string() })),
});

function family(id: string) {
  if (id.includes('muse')) return 'meta';
  if (id.includes('trinity')) return 'trinity';
  if (id.includes('kimi')) return 'kimi';
  if (id.includes('claude')) return 'anthropic';
  if (!id.includes('gpt')) return;
  if (['gpt-6.2', 'gpt-6-2', 'gpt-62', 'gpt-latest', 'gpt-sol-latest', 'gpt-astra-latest', 'gpt-terra-latest']
    .some(prefix => id.includes(prefix))) return 'gpt-6.2';
  return id.includes('astra') ? 'gpt-astra' : 'gpt';
}

export async function reconstruct(client: Pick<OpenCodeClient, 'server' | 'agent' | 'model'>, query: Query) {
  const pick = selection.safeParse(query).data;
  if (!pick) return { source: 'unavailable' };
  const options = { signal: AbortSignal.timeout(5000) };
  const { version } = await client.server.info(options);
  if (version !== '2.4.2') return { source: 'unsupported' };
  const agent = agentSchema.parse((await client.agent.get({ agentID: pick.agent }, options)).data);
  if (agent.id !== pick.agent) return { source: 'unavailable' };
  if (agent.protected || (agent.system && sensitiveInstruction(agent.system))) return { source: 'protected' };
  if (agent.system) return { source: 'agent', text: agent.system };

  const models = await client.model.list(undefined, options);
  const model = models.data.find(item => item.providerID === pick.provider && item.id === pick.model);
  const id = model?.id.toLowerCase();
  const source = id && family(id);
  if (!model || !source) return { source: 'missing' };

  const ids = [model.id.toLowerCase(), model.modelID.toLowerCase()];
  const patch = ids.some(name => name.includes('gpt-')) && !ids.some(name => name.includes('oss') || name.includes('gpt-4'));
  const allowed = (action: string) => agent.permissions.findLast(rule =>
    (rule.action === action || rule.action === '*') && rule.resource === '*')?.effect !== 'deny';
  const tools = [
    ...(allowed('shell') ? [guidance.shell] : []),
    ...(!patch && allowed('edit') ? [guidance.write, guidance.edit] : []),
  ];
  const template = source === 'anthropic' ? `${templates.system}\n\n${templates.anthropic}` : templates[source];
  const text = template.replace('${OPENCODE_TOOL_GUIDANCE}', tools.join('\n')).replaceAll('{{MODEL_NAME}}', () => model.name);
  return sensitiveInstruction(text) ? { source: 'protected' } : { source, text };
}
