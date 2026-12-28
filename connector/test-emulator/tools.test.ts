import { randomUUID } from 'node:crypto';
import { listLists, listTasks, type Db } from '@afk/shared';
import { choosePartner, getTeam } from '@afk/shared/team';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dbFor, SignedOutError } from '../src/firebase';
import { handleMcp } from '../src/mcp';

const env = {
  USE_EMULATORS: 'true',
  FIREBASE_API_KEY: 'demo',
  FIREBASE_PROJECT_ID: 'demo-astro-focus-kit',
};
const TODAY = '2026-12-31';
const NOW = new Date('2027-01-01T02:00:00Z'); // still the 31st in São Paulo
const base64 = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

let clock: number;
let uid: string;
let client: Client;

/** The emulator accepts a token that isn't signed. */
const asUser = <T>(work: (db: Db, uid: string) => Promise<T>, id = uid) => {
  const idToken = `${base64({ alg: 'none' })}.${base64({
    sub: id,
    user_id: id,
    aud: env.FIREBASE_PROJECT_ID,
    iss: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
    iat: 1,
    exp: 9_999_999_999,
  })}.`;
  return work(dbFor(env, { uid: id, idToken }), uid);
};

async function connect(withUser: typeof asUser = asUser) {
  const deps = {
    timeZone: 'America/Sao_Paulo',
    now: () => new Date((clock += 1000)),
    withUser: <T>(work: (db: Db, uid: string) => Promise<T>) => withUser(work),
  };
  // The official client, straight into our side
  const url = new URL('https://connector.example/mcp');
  const transport = new StreamableHTTPClientTransport(url, {
    fetch: (input, init) => handleMcp(new Request(input, init), deps),
  });
  client = new Client({ name: 'test', version: '1' });
  await client.connect(transport);
}

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [{ text }] = result.content as { text: string }[];
  return { failed: !!result.isError, text };
}
async function ok(name: string, args?: Record<string, unknown>) {
  const { failed, text } = await call(name, args);
  expect(failed, text).toBe(false);
  return JSON.parse(text);
}

beforeEach(async () => {
  clock = +NOW;
  uid = randomUUID();
  await connect();
});

it('tells Claude which day it is for the user', () => {
  expect(client.getInstructions()).toContain(`Today is ${TODAY}`);
});

it('tells Claude to keep private information out of Study', () => {
  expect(client.getInstructions()).toContain('Never save');
  expect(client.getInstructions()).toContain('invented');
});

it('offers nothing that deletes, and says what only reads', async () => {
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name)).toEqual([
    'get_today',
    'read',
    'add_to_list',
    'add_task',
    'add_note',
    'add_routine',
    'add_track',
    'add_goal',
    'set_done',
    'log_progress',
    'read_study',
    'set_study_profile',
    'add_study_subject',
    'plan_study_subject',
    'add_study_lesson',
    'give_study_feedback',
  ]);
  const readOnly = tools.filter((tool) => tool.annotations?.readOnlyHint);
  expect(readOnly.map(({ name }) => name)).toEqual([
    'get_today',
    'read',
    'read_study',
  ]);
});

describe('lists', () => {
  const items = async () =>
    (await asUser(listLists)).map((list) => [
      list.name,
      ...list.items.map(({ text, done }) => `${text}${done ? ' ✓' : ''}`),
    ]);

  it('asks before creating a list', async () => {
    const milk = { list: 'Lista de compras', items: ['Leite'] };
    const { failed, text } = await call('add_to_list', milk);
    expect(failed).toBe(true);
    expect(text).toContain('no list called "Lista de compras"');
    expect(await items()).toEqual([]);

    await ok('add_to_list', { ...milk, create_list: true });
    expect(await items()).toEqual([['Lista de compras', 'Leite']]);
  });

  it('finds the list by name and adds nothing twice', async () => {
    const list = 'Lista de compras';
    await ok('add_to_list', {
      list,
      items: ['Leite', 'Pão'],
      create_list: true,
    });
    const [{ items: saved }] = await ok('read', { kind: 'lists' });
    await ok('set_done', { kind: 'list_item', id: saved[1].id });
    expect(await items()).toEqual([[list, 'Leite', 'Pão ✓']]);

    const answer = await ok('add_to_list', {
      list: 'lista de COMPRAS',
      items: ['leite', 'pao', 'Ovos', 'ovos'],
    });
    expect(answer).toEqual({
      list,
      added: ['pao', 'Ovos'],
      alreadyThere: ['leite', 'ovos'],
    });
    expect(await items()).toEqual([[list, 'Leite', 'Pão', 'Ovos']]);
  });
});

it('adds tasks after the others, and checks them off', async () => {
  const { id } = await ok('add_task', { title: 'Pagar a luz' });
  await ok('add_task', { title: 'Ligar', description: 'à tarde' });
  await ok('add_task', { title: 'Depois', day: '2027-01-02' });
  await ok('set_done', { kind: 'task', id });
  const tasks = await asUser(listTasks);
  expect(tasks.map((t) => [t.title, t.day, t.order, t.status])).toEqual([
    ['Pagar a luz', TODAY, 0, 'done'],
    ['Ligar', TODAY, 1, 'onCourse'],
    ['Depois', '2027-01-02', 0, 'onCourse'],
  ]);
  expect((await ok('read', { kind: 'tasks' })).length).toBe(3);
  expect((await ok('get_today')).tasks).toEqual([
    { id, title: 'Pagar a luz', done: true },
    { id: tasks[1].id, title: 'Ligar', done: false },
  ]);
});

it('adds routines and ticks today', async () => {
  const { id } = await ok('add_routine', { name: 'Correr', time: '07:00' });
  await ok('add_routine', { name: 'Domingo', weekdays: [0] });
  await ok('add_routine', { name: 'Aluguel', day_of_month: 31 });
  await ok('set_done', { kind: 'routine', id });
  const { routines } = await ok('get_today');
  expect(routines.map((r: { name: string; done: boolean }) => [r.name, r.done]))
    // The 31st is a Thursday
    .toEqual([
      ['Correr', true],
      ['Aluguel', false],
    ]);
  const [saved] = await ok('read', { kind: 'routines' });
  expect(saved).toMatchObject({ name: 'Correr', lastDone: TODAY });
});

it('adds tracks and logs what was done', async () => {
  const book = { name: 'Mistborn', unit: 'pages', total: 643, done: 277 };
  const { id, today } = await ok('add_track', { ...book, due: '2027-01-01' });
  expect(today).toBe(183);
  const answer = await ok('log_progress', { track_id: id, amount: 30 });
  expect(answer).toMatchObject({ done: 307, total: 643, left: 153 });
  expect((await ok('get_today')).tracks).toMatchObject([{ leftToday: 153 }]);
});

it('gives XP to the partner', async () => {
  await asUser((db, id) => choosePartner(db, id, 'monaut'));
  const track = { name: 'Mistborn', unit: 'pages', total: 400, due: TODAY };
  const { id: track_id } = await ok('add_track', track);
  const half = await ok('log_progress', { track_id, amount: 1 });
  expect(half.partner).toBeUndefined();
  const left = half.left;
  expect(await ok('log_progress', { track_id, amount: left })).toMatchObject({
    partner: { name: 'Monaut', xp: 20, level: 5, leveledUp: false },
  });
  const { id } = await ok('add_goal', { name: 'Viajar', year: 2027 });
  expect(await ok('set_done', { kind: 'goal', id })).toMatchObject({
    partner: { xp: 200, level: 7, leveledUp: true },
  });
  await ok('set_done', { kind: 'goal', id, done: false });
  expect(await asUser(getTeam)).toMatchObject({ xp: { monaut: 20 } });
});

it('adds notes and goals', async () => {
  await ok('add_note', { text: 'Ideia' });
  const goal = await ok('add_goal', { name: 'Viajar', year: 2027 });
  await ok('set_done', { kind: 'goal', id: goal.id });
  expect(await ok('read', { kind: 'inbox' })).toMatchObject([
    { text: 'Ideia' },
  ]);
  expect(await ok('read', { kind: 'goals' })).toMatchObject([
    { name: 'Viajar', done: true },
  ]);
  expect(await ok('read', { kind: 'projects' })).toEqual([]);
});

it.each([
  ['add_task', { title: 'x', day: '2027-02-30' }],
  ['add_task', { title: 'x', day: '2026-12-30' }],
  ['add_task', { title: ' ' }],
  ['add_note', { text: 'x'.repeat(201) }],
  ['add_routine', { name: 'x', time: '25:00' }],
  ['add_routine', { name: 'x', weekdays: [1], day_of_month: 1 }],
  ['add_track', { name: 'x', unit: 'p', total: 1, done: 2, due: '2027-01-01' }],
  ['set_done', { kind: 'task', id: 'nope' }],
  ['set_done', { kind: 'list_item', id: 'nope' }],
  ['log_progress', { track_id: 'nope', amount: 1 }],
])('refuses %s with %j', async (name, args) => {
  const { failed, text } = await call(name, args);
  expect(failed).toBe(true);
  expect(text).not.toContain('Astro could not do this');
});

it('reaches only what belongs to the user', async () => {
  vi.spyOn(console, 'error').mockReturnValue();
  await connect((work) => asUser(work, 'someone-else'));
  expect((await call('read', { kind: 'lists' })).failed).toBe(true);
  expect((await call('add_note', { text: 'x' })).failed).toBe(true);
});

it('says when the sign-in ended', async () => {
  await connect(async () => {
    throw new SignedOutError();
  });
  expect((await call('get_today')).text).toContain('disconnect and connect');
});

it('answers what it does not know in the way of the protocol', async () => {
  await client.ping();
  await expect(client.listPrompts()).rejects.toThrow();
  await expect(client.callTool({ name: 'delete_everything' })).rejects.toThrow(
    'no tool called delete_everything'
  );
});
