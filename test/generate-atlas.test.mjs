// Tests de la logique pure de generate-atlas.mjs (node:test, zéro dépendance).
// Fixtures synthétiques : aucun transcript réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLines, statusFromTs, textOf, bucketOf, keywords, suggestAgent, renderHtml,
} from '../generate-atlas.mjs';

const CWD = '/tmp/projet-demo';
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();

// Fabrique de lignes JSONL au format Claude Code (une ligne = un bloc de contenu).
const user = (content, min = 5) => JSON.stringify({ type: 'user', cwd: CWD, timestamp: ago(min), message: { role: 'user', content } });
const asst = (content, min = 5) => JSON.stringify({ type: 'assistant', cwd: CWD, timestamp: ago(min), message: { role: 'assistant', model: 'claude-test', content } });
const text = (t) => ({ type: 'text', text: t });
const toolUse = (id, name, input = {}) => ({ type: 'tool_use', id, name, input });
const toolResult = (id) => ({ type: 'tool_result', tool_use_id: id, content: 'ok' });

test('statusFromTs : active < 30 min, idle < 12 h, stale au-delà ou sans date', () => {
  assert.equal(statusFromTs(ago(5)), 'active');
  assert.equal(statusFromTs(ago(120)), 'idle');
  assert.equal(statusFromTs(ago(13 * 60)), 'stale');
  assert.equal(statusFromTs(undefined), 'stale');
});

test('textOf : chaîne, tableau de blocs, autre', () => {
  assert.equal(textOf('bonjour'), 'bonjour');
  assert.equal(textOf([text('a'), toolResult('x'), text('b')]), 'a b');
  assert.equal(textOf(null), '');
});

test('bucketOf : racine meta, autre, absent', () => {
  assert.equal(bucketOf('X:\\dev\\claude\\outil'), 'meta');
  assert.equal(bucketOf('/home/demo/ailleurs'), 'autre');
  assert.equal(bucketOf(undefined), 'autre');
});

test('parseLines : sans cwd ou vide → null', () => {
  assert.equal(parseLines([], 's'), null);
  assert.equal(parseLines([JSON.stringify({ type: 'user', message: { content: 'x' } })], 's'), null);
});

test('parseLines : titre, sujet, compteur et lignes invalides ignorées', () => {
  const s = parseLines([
    'pas du json',
    user('<command-name>/clear</command-name>'),
    user('Corrige le bug du parseur'),
    asst([text('Fait.')]),
  ], 'sess-1');
  assert.equal(s.id, 'sess-1');
  assert.equal(s.cwd, CWD);
  assert.equal(s.model, 'claude-test');
  assert.equal(s.userMsgs, 1);
  assert.equal(s.title, 'Corrige le bug du parseur');
  assert.equal(s.status, 'active');
});

test('parseLines : custom-title prime sur le dernier message', () => {
  const s = parseLines([user('message quelconque'), JSON.stringify({ type: 'custom-title', title: 'Mon titre' })], 's');
  assert.equal(s.title, 'Mon titre');
});

test('bloquante : dernier vrai message = texte assistant', () => {
  const s = parseLines([user('question ?'), asst([text('Réponse, à toi.')])], 's');
  assert.equal(s.bloquante, true);
});

test('bloquante : faux si Oscar a écrit en dernier', () => {
  const s = parseLines([asst([text('Réponse.')]), user('merci, continue')], 's');
  assert.equal(s.bloquante, false);
});

test('bloquante : une injection de hook (« <… ») ne compte pas comme réponse', () => {
  const s = parseLines([asst([text('Réponse.')]), user([text('<system-reminder>x</system-reminder>')])], 's');
  assert.equal(s.bloquante, true);
});

test('bloquante : remis à zéro sur une session stale', () => {
  const s = parseLines([user('q', 20 * 60), asst([text('r')], 20 * 60)], 's');
  assert.equal(s.status, 'stale');
  assert.equal(s.bloquante, false);
});

test('agents actifs : Agent sans tool_result = en cours, avec = terminé', () => {
  const running = parseLines([user('lance'), asst([toolUse('t1', 'Agent', { subagent_type: 'explorer' })])], 's');
  assert.equal(running.agentsRunning, true);
  assert.equal(running.agentsRunningCount, 1);
  assert.deepEqual(running.agents, [{ name: 'explorer', n: 1 }]);

  const done = parseLines([
    user('lance'), asst([toolUse('t1', 'Agent', { subagent_type: 'explorer' })]), user([toolResult('t1')]),
  ], 's');
  assert.equal(done.agentsRunning, false);
  assert.equal(done.agentsRunningCount, 0);
});

test('agents actifs : remis à zéro sur une session stale', () => {
  const s = parseLines([user('lance', 20 * 60), asst([toolUse('t1', 'Agent', {})], 20 * 60)], 's');
  assert.equal(s.agentsRunning, false);
  assert.equal(s.agentsRunningCount, 0);
});

test('suggestAgent : au moins 2 mots-clés communs, sinon rien', () => {
  const registry = [
    { name: 'pricing', desc: '', kw: keywords('tarifs abonnement pricing offre') },
    { name: 'design', desc: '', kw: keywords('maquette couleurs typographie') },
  ];
  const hit = suggestAgent('revoir les tarifs de abonnement annuel', registry);
  assert.equal(hit.name, 'pricing');
  assert.equal(hit.score, 2);
  assert.equal(suggestAgent('revoir les tarifs', registry), null);
  assert.equal(suggestAgent('', registry), null);
});

test('keywords : mots de 4 lettres ou plus, sans mots vides ni doublons', () => {
  assert.deepEqual(keywords('Pour le Design du design avec agent'), ['design']);
});

test('renderHtml : un titre contenant </script> ne ferme pas la balise script', () => {
  const html = renderHtml({
    generatedAt: new Date().toISOString(), windowDays: 14,
    stats: { projects: 0, sessions: 0, active: 0, bloquante: 0, agentsRunning: 0, collisions: 0 },
    buckets: [], projects: [{ path: CWD, sessions: [{ title: 'x</script><b>' }] }],
    registry: { skills: [], agents: [], hooks: [], packages: [], dashboards: [] }, chantiers: [],
  });
  assert.equal(html.match(/<\/script>/gi).length, 1);
});

test('bloquante : faux quand Claude enchaîne des outils après un texte (tour en cours)', () => {
  const s = parseLines([
    user('corrige le parseur'),
    asst([text('Je lis le fichier.')]),
    asst([toolUse('r1', 'Read', { file_path: 'x' })]),
  ], 's');
  assert.equal(s.bloquante, false);
  const s2 = parseLines([
    user('corrige le parseur'),
    asst([text('Je lis le fichier.')]),
    asst([toolUse('r1', 'Read', { file_path: 'x' })]),
    user([toolResult('r1')]),
  ], 's');
  assert.equal(s2.bloquante, false);
});

test('bloquante : vrai quand Claude pose une question par outil (AskUserQuestion, ExitPlanMode)', () => {
  for (const name of ['AskUserQuestion', 'ExitPlanMode']) {
    const s = parseLines([user('fais le plan'), asst([toolUse('q1', name, {})])], 's');
    assert.equal(s.bloquante, true, name);
  }
});

test('bloquante : hook injecté avec CRLF de tête ne compte pas comme réponse', () => {
  const s = parseLines([asst([text('Réponse.')]), user('\r\n<system-reminder>x</system-reminder>')], 's');
  assert.equal(s.bloquante, true);
  assert.equal(s.userMsgs, 0);
});

test('bloquante : les messages de sous-agent (isSidechain) sont ignorés', () => {
  const side = JSON.stringify({ type: 'assistant', isSidechain: true, cwd: CWD, timestamp: ago(4), message: { content: [text('rapport du sous-agent')] } });
  const s = parseLines([asst([text('Réponse.')]), user('ok merci'), side], 's');
  assert.equal(s.bloquante, false);
});
