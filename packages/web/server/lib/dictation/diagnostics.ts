import { channel, type ChannelListener } from 'node:diagnostics_channel';
import { open, rename, unlink } from 'node:fs/promises';
import { z } from 'zod';
import { DICTATION_HISTORY_LIMIT, replayDirectory } from './private-directory.js';

export const dictationEvents = channel('openchamber.dictation');
const id = z.string().regex(/^[a-f0-9]{32}$/);
export const dialFailure = z.object({
  dial_id: id,
  age_ms: z.number().int().min(0).max(86400000),
  phases: z.array(z.object({
    event: z.enum(['connect', 'auth', 'auth_done', 'auth_failed', 'url', 'url_done', 'socket_created',
      'socket_open', 'socket_error', 'close', 'connect_timeout', 'dial_failed']),
    elapsed_ms: z.number().int().min(0).max(86400000),
    code: z.number().int().min(0).max(4999).optional(),
  }).strict()).min(1).max(16),
}).strict();

type Attempt = {
  dial_id: string;
  started: number;
  trace_id?: string;
  phases?: z.infer<typeof dialFailure>['phases'];
  events: { at: number; event: string }[];
};

async function snapshot(directory: string, rows: Attempt[]) {
  const dir = await replayDirectory(directory);
  const root = `/proc/self/fd/${dir.fd}`;
  const temp = `${root}/.connections.tmp`;
  try {
    await unlink(temp).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    const file = await open(temp, 'wx', 0o600);
    try {
      await file.writeFile(JSON.stringify(rows));
    } finally {
      await file.close();
    }
    await rename(temp, `${root}/connections.json`);
  } finally {
    await dir.close();
  }
}

export function createDiagnostics(directory = process.env.OCH_DICTATION_REPLAY_DIR) {
  const rows: Attempt[] = [];
  const pending = new Map<string, Attempt>();
  let stopped = false;
  let dirty = false;
  let writing: Promise<void> | undefined;
  async function drain(path: string) {
    while (dirty) {
      dirty = false;
      await snapshot(path, rows).catch(() => undefined);
    }
    writing = undefined;
  }
  function record(row: Attempt | undefined, event: string) {
    if (stopped || !row) return;
    if (row.events.length < 48) row.events.push({ at: Date.now(), event });
    if (!directory || !rows.includes(row)) return;
    dirty = true;
    writing ??= drain(directory);
  }
  function begin(dial_id: string, started = Date.now()) {
    const row: Attempt = pending.get(dial_id) ?? { dial_id, started, events: [] };
    pending.delete(dial_id);
    rows.push(row);
    rows.sort((a, b) => a.started - b.started);
    if (rows.length > DICTATION_HISTORY_LIMIT) rows.shift();
    return row;
  }
  function latest(dial: string) {
    return rows.findLast(row => row.dial_id === dial);
  }
  const onEvent: ChannelListener = message => {
    const line = z.string().max(256).safeParse(message).data;
    if (!line) return;
    const trace = /trace_id=([a-f0-9]{32}) /.exec(line)?.[1];
    if (trace) record(rows.findLast(row => row.trace_id === trace), line);
  };
  dictationEvents.subscribe(onEvent);
  return {
    failure(report: z.infer<typeof dialFailure>) {
      if (stopped) return false;
      const { dial_id, phases, age_ms } = report;
      const row = latest(dial_id) ?? begin(dial_id, Date.now() - age_ms);
      row.phases = phases;
      record(row, 'client_failure');
      return true;
    },
    upgrade(dial: string) {
      const row: Attempt = { dial_id: dial, started: Date.now(), events: [] };
      pending.set(dial, row);
      if (pending.size > 3) {
        const oldest = pending.keys().next();
        if (!oldest.done) pending.delete(oldest.value);
      }
      record(row, 'upgrade_received');
    },
    rejected(dial: string, status: number) {
      record(pending.get(dial), `upgrade_failed status=${status}`);
    },
    authorized(dial: string) {
      const row = latest(dial) ?? begin(dial);
      record(row, 'upgrade_authorized');
    },
    connection(dial: string, event: string) {
      record(latest(dial), event);
    },
    start(dial: string, trace: string) {
      const row = latest(dial);
      if (!row || (row.trace_id && row.trace_id !== trace)) begin(dial).trace_id = trace;
      else row.trace_id = trace;
    },
    async stop() {
      stopped = true;
      dictationEvents.unsubscribe(onEvent);
      if (!writing) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([writing, new Promise<void>(resolve => { timer = setTimeout(resolve, 1000); })]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
