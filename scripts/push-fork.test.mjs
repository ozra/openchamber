import { expect, test } from 'bun:test';
import { pushFork } from './push-fork.mjs';

const head = 'a'.repeat(40);
const previous = 'b'.repeat(40);

function fixture(overrides = {}) {
  const state = {
    branch: 'refs/heads/main', revision: head, base: '2.10.2', dirty: '', remote: previous, tags: [],
    url: 'git@github.com:ozra/openchamber.git', pushes: [], tested: false,
    ...overrides,
  };
  const git = (command, ...args) => {
    switch (command) {
      case 'symbolic-ref': return state.branch;
      case 'rev-parse': return state.revision;
      case 'status': return state.dirty;
      case 'show': return JSON.stringify({ version: state.base });
      case 'worktree':
        if (args[0] === 'add') state.checkout = { directory: args[2], revision: args[3] };
        if (args[0] === 'remove') state.removed = args[1];
        return '';
      case 'remote': return state.url;
      case 'ls-remote': return [
        `${state.remote}\trefs/heads/main`,
        ...state.tags.map(tag => `${previous}\trefs/tags/${tag}`),
      ].join('\n');
      case 'merge-base':
        if (state.diverged) throw new Error('Diverged');
        return '';
      case 'push':
        state.pushes.push(args);
        if (state.rejected) throw new Error('Remote rejected update');
        return '';
      case 'tag': return '';
      default: throw new Error(`Unexpected operation: ${command}`);
    }
  };
  const publish = (args = []) => pushFork({
    git, args,
    testSuite: directory => { state.tested = directory; state.duringTests?.(state); },
  });
  return { state, publish };
}

test('one atomic publication for the tested main tip, starting at orc1', () => {
  const { state, publish } = fixture();
  expect(publish()).toBe('2.10.2-orc1');
  expect(state.checkout).toEqual({ directory: state.tested, revision: head });
  expect(state.tested).not.toBe(process.cwd());
  expect(state.removed).toBe(state.tested);
  expect(state.pushes).toHaveLength(1);
  expect(state.pushes[0]).toContain('--atomic');
  expect(state.pushes[0]).toContain(`${head}:refs/heads/main`);
  expect(state.pushes[0]).toContain(`${head}:refs/tags/orc1-2.10.2`);
});

test('only an explicit single --skip-tests skips the checkout and suite, not the Git safeguards', () => {
  const { state, publish } = fixture();
  for (const args of [['--skip-test'], ['--skip-tests', '--skip-tests'], ['--skip-tests', '--force']]) {
    expect(() => publish(args)).toThrow('Usage');
  }
  expect(state.pushes).toHaveLength(0);
  expect(publish(['--skip-tests'])).toBe('2.10.2-orc1');
  expect(state.checkout).toBeUndefined();
  expect(state.tested).toBe(false);
  const normal = fixture();
  normal.publish();
  expect(state.pushes).toEqual(normal.state.pushes);
  for (const options of [{ dirty: ' M package.json' }, { diverged: true }, { url: 'wrong' }, { remote: head }]) {
    const blocked = fixture(options);
    expect(() => blocked.publish(['--skip-tests'])).toThrow();
    expect(blocked.state.pushes).toHaveLength(0);
  }
});

test('a rejected push consumes no number and the sequence survives a base upgrade', () => {
  const { state, publish } = fixture({ tags: ['orc10-2.9.0', 'orc9-2.8.1', 'orc91-unrelated'], rejected: true });
  expect(publish).toThrow('Remote rejected');
  state.rejected = false;
  expect(publish()).toBe('2.10.2-orc11');
  expect(state.pushes[1]).toEqual(state.pushes[0]);
});

test('no publication on a failed suite, changed checkout, wrong target or non-advancing push', () => {
  for (const options of [
    { duringTests: () => { throw new Error('Suite failed'); } },
    { duringTests: state => { state.revision = previous; } },
    { duringTests: state => { state.dirty = ' M package.json'; } },
    { duringTests: state => { state.remote = head; } },
    { duringTests: state => { state.tags.push('orc1-2.10.2'); } },
    { url: 'https://github.com/openchamber/openchamber.git' },
    { branch: 'refs/heads/topic' }, { remote: head }, { diverged: true }, { base: '2.11.0-canary' },
  ]) {
    const { state, publish } = fixture(options);
    expect(publish).toThrow();
    expect(state.pushes).toHaveLength(0);
  }
});
