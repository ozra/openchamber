import { z } from 'zod';

type SourceValue = z.infer<ReturnType<typeof z.json>>;
const machinesSchema = z.array(z.string()).min(1);
const machineEntries = z.array(z.strictObject({
  name: z.string(), availability: z.enum(['usable', 'needs-you']),
})).min(1);
const skillsSchema = z.array(z.object({ id: z.string(), name: z.string(), description: z.string() }));
const serversSchema = z.array(z.object({
  server: z.string(), instructions: z.string(), codemode: z.literal(false).optional(),
}));
const referencesSchema = z.array(z.object({
  name: z.string(), path: z.string(), description: z.string().optional(),
}));
const catalogSchema = z.object({
  total: z.number(),
  namespaces: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    tools: z.array(z.string()),
    entries: z.array(z.object({ path: z.string(), line: z.string() })),
  })),
});

export function renderSkills(value: SourceValue) {
  const { data: skills } = skillsSchema.safeParse(value);
  if (!skills) return;
  return [
    'Skills provide specialized instructions and workflows for specific tasks.',
    'Use the skill tool to load a skill when a task matches its description.',
    'The user may also invoke a skill directly. When that happens, its instructions appear in the conversation as a <skill_content> block, the same shape the skill tool returns. A skill that is already present this way does not need to be invoked again.',
    ...(skills.length === 0 ? ['No skills are currently available.'] : [
      '<available_skills>',
      ...skills.flatMap((skill) => [
        '  <skill>',
        `    <id>${skill.id}</id>`,
        `    <name>${skill.name}</name>`,
        `    <description>${skill.description}</description>`,
        '  </skill>',
      ]),
      '</available_skills>',
    ]),
  ].join('\n');
}

export function renderServers(value: SourceValue) {
  const { data: servers } = serversSchema.safeParse(value);
  if (!servers) return;
  return ['<mcp_instructions>', ...servers.flatMap((server) => {
    const namespace = server.server.replace(/[^a-zA-Z0-9_-]/g, '_');
    return [
      `  <server name="${server.server}">`,
      ...(server.codemode === false ? [] : [
        `    Use tools from this server through \`execute\` under \`tools[${JSON.stringify(namespace)}]\`.`,
      ]),
      ...server.instructions.split('\n').map((line) => `    ${line}`),
      '  </server>',
    ];
  }), '</mcp_instructions>'].join('\n');
}

export function renderReferences(value: SourceValue) {
  const { data: references } = referencesSchema.safeParse(value);
  if (!references) return;
  return [
    'Project references provide additional directories that can be accessed when relevant.',
    '<available_references>',
    ...references.flatMap((ref) => [
      '  <reference>',
      `    <name>${ref.name}</name>`,
      `    <path>${ref.path}</path>`,
      ...(ref.description === undefined ? [] : [`    <description>${ref.description}</description>`]),
      '  </reference>',
    ]),
    '</available_references>',
  ].join('\n');
}

export function renderMachines(value: SourceValue, v2 = false) {
  const entries = v2 ? machineEntries.safeParse(value).data : undefined;
  const names = v2 ? entries?.filter(entry => entry.availability === 'usable').map(entry => entry.name)
    : machinesSchema.safeParse(value).data;
  if (!names) return;
  const blocked = entries?.filter(entry => entry.availability === 'needs-you').map(entry => entry.name);
  const restriction = v2 ? ' Only these listed machines can be named in paths; use the shell tool (such as ssh) for any other host.' : '';
  const lines = [];
  if (names.length) lines.push(`Other machines are available: ${names.join(', ')}.
Name one in a path, as in ${names[0]}:/work/file, for the read, write, edit and patch tools, and as the shell tool's workdir to run a command there.${restriction} A machine path is absolute or starts with ~/ for that machine's home. grep and glob cannot search another machine; run a search command there with the shell tool instead. A machine may be offline; the tool says so when it is.`);
  if (blocked?.length) lines.push(`These machines can't be used until someone acts on that machine or this server: ${blocked.join(', ')}.`);
  return lines.join('\n');
}

const partialCatalog = `The catalog is partial. Before calling a tool that is not listed below, find it with the global \`search(...)\` function. Do not guess tool names. Each result's \`path\` is the complete call expression: write it out as code, for example \`await tools.ns.tool_name({ ... })\`. Do not use it as a key such as \`tools[path]\`.

- search(query: string | {
  query?: string,
  namespace?: string,
  /** @integer @exclusiveMinimum 0 */
  limit?: number,
  /** @integer @minimum 0 */
  offset?: number,
}): {
  items: Array<{
      path: string,
      description: string,
      signature: string,
    }>,
  /** @integer @minimum 0 */
  remaining: number,
  next: {
      /** @integer @minimum 0 */
      offset: number,
    } | null,
}`;

const emptyCatalog = 'No Code Mode tools are currently available. Later Code Mode catalog updates may add or remove tools. Do not call `execute` unless there is at least one available Code Mode tool.';
const renderedCatalog = z.strictObject({
  header: z.string(),
  blocks: z.array(z.union([
    z.strictObject({ _tag: z.enum(['other', 'more']), text: z.string() }),
    z.strictObject({ _tag: z.enum(['tool', 'namespace', 'unlisted']), path: z.array(z.string()).min(1), text: z.string() }),
  ])),
});

export function renderCatalog(value: SourceValue) {
  const current = renderedCatalog.safeParse(value).data;
  if (current) {
    if (!current.blocks.length) return emptyCatalog;
    const tools: string[] = [];
    const namespaces: string[] = [];
    for (const block of current.blocks) {
      if (block._tag === 'namespace' || (block._tag === 'tool' && block.path.length > 1)) namespaces.push(block.text);
      else tools.push(block.text);
    }
    return [
      current.header,
      ...(tools.length ? [`## Tools\n\n${tools.join('\n')}`] : []),
      ...(namespaces.length ? [`## Namespaces\n\nA namespace is not a tool. Call \`search({ namespace })\` to find its tools.\n${namespaces.join('\n')}`] : []),
    ].join('\n\n');
  }
  const { data: catalog } = catalogSchema.safeParse(value);
  if (!catalog) return;
  let total = 0;
  let partial = false;
  const lines: string[] = [];
  for (const ns of catalog.namespaces) {
    const tools = new Set(ns.tools);
    if (!ns.entries.every((entry) => tools.has(entry.path))) return;
    const shown = ns.entries.length;
    if (shown > tools.size) return;
    total += tools.size;
    const count = tools.size === 1 ? '1 tool' : `${tools.size} tools`;
    const label = shown === tools.size ? count : `${count}, ${shown || 'none'} shown`;
    if (shown < tools.size) partial = true;
    lines.push(`- ${ns.name} (${label})${ns.description === undefined ? '' : ` // ${ns.description}`}`);
    for (const entry of ns.entries) lines.push(entry.line);
  }
  if (total !== catalog.total) return;
  if (!total) return emptyCatalog;
  return `# Code Mode

The tools listed below${partial ? ', and `search`,' : ''} cannot be called directly: they only work as JavaScript inside the \`execute\` tool. Every other tool you have is a normal tool call: call it directly, never inside \`execute\`.

${partial ? partialCatalog : 'The catalog is complete. Do not guess tool names.'}

## Code Mode tools (call only inside \`execute\`)

${lines.join('\n')}`;
}
