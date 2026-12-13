const { EmbedBuilder, PermissionFlagsBits: P } = require('discord.js');
const crypto = require('crypto');
const db = require('./db');

const defaults = () => ({
  color: '#5865F2',
  roles: { admin: [], mod: [], staff: [], higherup: [], autorole: [] },
  channels: { welcome: null, goodbye: null, suggestions: null, starboard: null, polls: null, applications: null, staffAnnounce: null, staffLeave: null, dailyQuestion: null, mcChat: null, mcStatus: null, sales: null, levelUp: null, logs: {} },
  welcome: { enabled: true, image: true },
  messages: {
    welcome: 'Welcome to **{server}**, {user}! You are member #{count}.',
    goodbye: '**{username}** has left **{server}**.',
    ticketOpen: 'Thanks for opening a ticket, {user}! A staff member will be with you shortly.',
    levelUp: '🎉 {user} reached **level {level}**!',
  },
  automod: { enabled: true, spam: true, links: true, invites: true, raid: true, spamLimit: 5, spamSeconds: 5, raidJoins: 8, raidSeconds: 10, linkWhitelist: ['tenor.com', 'giphy.com', 'discord.com', 'youtube.com', 'youtu.be'], escalation: { 3: 'timeout', 5: 'kick', 7: 'ban' } },
  ticket: {
    counter: 0, transcriptChannel: null, openCategory: null, maxOpen: 3,
    categories: [
      { id: 'general', label: 'General Support', emoji: '💬', description: 'Questions and general help', roles: [] },
      { id: 'staff_report', label: 'Staff Report', emoji: '🚨', description: 'Report a staff member', roles: [] },
      { id: 'bug_report', label: 'Bug Report', emoji: '🐛', description: 'Report a bug or glitch', roles: [] },
      { id: 'higher_ups', label: 'Higher Ups', emoji: '👑', description: 'Talk to the server leadership', roles: [] },
      { id: 'other', label: 'Other Inquiries', emoji: '📩', description: 'Anything else', roles: [] },
    ],
  },
  staff: { quota: 10 },
  minecraft: { ip: null, port: 25565, premium: true, verify: false, secret: crypto.randomBytes(16).toString('hex') },
  economy: {
    currency: '🪙', daily: 500, weekly: 3500,
    shop: [
      { id: 'bread', name: 'Bread', price: 50, emoji: '🍞' },
      { id: 'diamond', name: 'Diamond', price: 1000, emoji: '💎' },
      { id: 'netherite', name: 'Netherite Ingot', price: 5000, emoji: '🔗' },
      { id: 'totem', name: 'Totem of Undying', price: 8000, emoji: '🗿' },
      { id: 'elytra', name: 'Elytra', price: 25000, emoji: '🪽' },
    ],
  },
  levels: { enabled: true, rewards: {} },
  starboard: { threshold: 3, emoji: '⭐' },
  dailyQuestion: { enabled: false, hour: 12, last: null, questions: ['What is your favourite biome?', 'What was the first thing you built in Minecraft?', 'Best mob and why?', 'What is your dream base location?', 'Which Minecraft update was the best?'] },
  store: { payment: 'A staff member will send you payment instructions shortly.', products: {}, codes: {} },
  perms: {},
});

function getConfig(gid) {
  const all = db.col('guilds'), d = defaults();
  let c = all[gid];
  if (!c) { c = all[gid] = d; db.save(); } else for (const k in d) if (!(k in c)) c[k] = d[k];
  return c;
}

const COLORS = { ok: 0x57F287, err: 0xED4245, warn: 0xFEE75C };
function emb(gid, o = {}) {
  const e = new EmbedBuilder().setColor(o.color ?? getConfig(gid).color).setTimestamp();
  if (o.title) e.setTitle(o.title); if (o.description) e.setDescription(o.description);
  if (o.fields?.length) e.addFields(o.fields); if (o.footer) e.setFooter({ text: o.footer });
  if (o.thumbnail) e.setThumbnail(o.thumbnail); if (o.image) e.setImage(o.image); if (o.author) e.setAuthor(o.author);
  return e;
}
const send = (i, p) => (i.deferred || i.replied) ? i.editReply(p) : i.reply(p);
const ok = (i, text, eph = false) => send(i, { embeds: [new EmbedBuilder().setColor(COLORS.ok).setDescription('✅ ' + text)], ...((!i.deferred && !i.replied && eph) ? { flags: 64 } : {}) });
const fail = (i, text) => send(i, { embeds: [new EmbedBuilder().setColor(COLORS.err).setDescription('❌ ' + text)], ...((!i.deferred && !i.replied) ? { flags: 64 } : {}) });

// ---- permissions ----
const has = (m, ids) => ids.some(id => m.roles.cache.has(id));
const isAdmin = m => m.permissions.has(P.Administrator) || has(m, getConfig(m.guild.id).roles.admin);
const isHigher = m => isAdmin(m) || has(m, getConfig(m.guild.id).roles.higherup);
const isMod = m => isHigher(m) || m.permissions.has(P.ModerateMembers) || m.permissions.has(P.ManageMessages) || has(m, getConfig(m.guild.id).roles.mod);
const isStaff = m => isMod(m) || has(m, getConfig(m.guild.id).roles.staff);

// ---- logging ----
async function sendLog(guild, type, embed, files) {
  const l = getConfig(guild.id).channels.logs;
  const id = l[type] || l.default; if (!id) return;
  const ch = guild.channels.cache.get(id) || await guild.channels.fetch(id).catch(() => null);
  if (ch?.isTextBased()) ch.send({ embeds: [embed], files }).catch(() => {});
}
const dashLog = (i, text) => sendLog(i.guild, 'dashboard', emb(i.guild.id, { title: '⚙️ Configuration changed', description: text, footer: `By ${i.user.username}` }));

// ---- helpers ----
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const weekKey = () => Math.floor(Date.now() / 604800000);
const tpl = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`);
function parseDuration(s) {
  const m = /^(\d+)\s*(s|m|h|d|w)$/i.exec((s || '').trim()); if (!m) return null;
  return +m[1] * { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[m[2].toLowerCase()];
}
function fmtDur(ms) {
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return [d && d + 'd', h && h + 'h', m && m + 'm', (!d && !h && !m || x && !d && !h) && x + 's'].filter(Boolean).join(' ') || '0s';
}
const fmtMin = m => { m = Math.floor(m || 0); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`; };
function parseAmount(str, max) {
  str = String(str).toLowerCase().replace(/,/g, '').trim();
  if (str === 'all' || str === 'max') return max; if (str === 'half') return Math.floor(max / 2);
  const m = /^(\d+(?:\.\d+)?)([km])?$/.exec(str); if (!m) return null;
  return Math.floor(+m[1] * ({ k: 1e3, m: 1e6 }[m[2]] || 1));
}

// ---- user records / leveling ----
function getUser(gid, uid) {
  return db.col('users')[`${gid}:${uid}`] ??= { bal: 0, bank: 0, xp: 0, level: 0, msgs: 0, inv: {}, cd: {}, streak: 0, mc: null, lastXp: 0, daily: { date: '', msgs: 0, games: 0, works: 0, claimed: false } };
}
function dailyProg(u) { if (u.daily.date !== today()) u.daily = { date: today(), msgs: 0, games: 0, works: 0, claimed: false }; return u.daily; }
const xpFor = l => 5 * l * l + 50 * l + 100;
function levelInfo(total) { let l = 0, x = total; while (x >= xpFor(l)) { x -= xpFor(l); l++; } return { level: l, cur: x, need: xpFor(l) }; }
function bumpStaff(gid, uid, field, n = 1) {
  const r = db.col('staffstats')[`${gid}:${uid}`] ??= { actions: 0, tickets: 0, claims: 0, messages: 0, ratings: [], last: 0, weeks: {} };
  r[field] = (r[field] || 0) + n; const w = weekKey();
  if (field !== 'messages') r.weeks[w] = (r.weeks[w] || 0) + n;
  r.last = Date.now(); db.save();
}

// ---- slash option shortcuts ----
const o = {
  user: (n = 'user', d = 'Target user', r = true) => x => x.setName(n).setDescription(d).setRequired(r),
  str: (n, d, r = false, choices) => x => { x.setName(n).setDescription(d).setRequired(r); if (choices) x.addChoices(...choices.map(c => typeof c === 'string' ? { name: c, value: c } : c)); return x; },
  int: (n, d, r = false, min, max) => x => { x.setName(n).setDescription(d).setRequired(r); if (min != null) x.setMinValue(min); if (max != null) x.setMaxValue(max); return x; },
  chan: (n, d, r = false) => x => x.setName(n).setDescription(d).setRequired(r).addChannelTypes(0, 5),
  role: (n, d, r = false) => x => x.setName(n).setDescription(d).setRequired(r),
  bool: (n, d, r = false) => x => x.setName(n).setDescription(d).setRequired(r),
};

module.exports = { defaults, getConfig, emb, send, ok, fail, COLORS, isAdmin, isHigher, isMod, isStaff, has, sendLog, dashLog, rand, pick, shuffle, sleep, today, weekKey, tpl, parseDuration, fmtDur, fmtMin, parseAmount, getUser, dailyProg, xpFor, levelInfo, bumpStaff, o };
