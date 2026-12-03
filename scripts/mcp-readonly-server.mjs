#!/usr/bin/env node
/**
 * 《卡莱恩编年史》本地只读 MCP Streamable HTTP 服务器（内置标准 OAuth 2.1 + PKCE + RFC 9728/8414/7591 DCR）
 * 零外部依赖（Node 20/24 原生）。
 *
 * 专为 Google Gemini 应用「关联应用 → + 自定义 → 连接到 MCP 服务器」设计：
 * - 完整实现 MCP Streamable HTTP (2025-11-25 / 2025-06-18 / 2025-03-26)
 * - 完整实现 OAuth 2.1 发现 (/.well-known/oauth-protected-resource & /.well-known/oauth-authorization-server)
 * - 完整实现动态客户端注册 (/oauth/register) 与静态预设凭据兼容
 * - 授权页要求输入 6 位一次性配对码 (MCP_PAIRING_PIN)，杜绝公网陌生人滥用
 * - 严格只读沙盒锁死在 d:\西幻冒险，强制屏蔽 .env / .git / 密钥文件
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(process.env.MCP_WORKSPACE_ROOT || path.join(SCRIPT_DIR, '..'));
const HOST = '127.0.0.1';
const PORT = Number(process.env.MCP_PORT || 8787);

// 6-digit pairing PIN shown to the local owner; required on OAuth consent page
const PAIRING_PIN = (process.env.MCP_PAIRING_PIN || String(crypto.randomInt(100000, 999999))).trim();
// Optional static OAuth client credentials (for manual fallback in "其他设置")
const STATIC_CLIENT_ID = (process.env.MCP_STATIC_CLIENT_ID || 'kalain-gemini-readonly').trim();
const STATIC_CLIENT_SECRET = (process.env.MCP_STATIC_CLIENT_SECRET || crypto.randomBytes(16).toString('hex')).trim();

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  '.wrangler',
  '.netlify',
  '.playwright-cli',
  '.claude',
  'output',
  'tmp_audio_raw',
  'tmp_vfx_preview',
  'tmp_video_preview',
]);

const BLOCKED_FILE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /secret/i,
  /credential/i,
  /token\.json$/i,
];

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.css', '.html',
  '.md', '.txt', '.py', '.ps1', '.toml', '.yml', '.yaml', '.svg',
  '.example', '.gitignore',
]);

// In-memory OAuth 2.1 state (lives only while this local process runs)
const registeredClients = new Map();
registeredClients.set(STATIC_CLIENT_ID, {
  client_id: STATIC_CLIENT_ID,
  client_secret: STATIC_CLIENT_SECRET,
  client_name: 'Kalain Static Client',
  redirect_uris: [], // allow any https redirect_uri for static client
  token_endpoint_auth_method: 'client_secret_post',
});

const authCodes = new Map(); // code -> { client_id, redirect_uri, code_challenge, code_challenge_method, scope, expiresAt }
const accessTokens = new Map(); // token -> { client_id, scope, expiresAt }
const refreshTokens = new Map(); // token -> { client_id, scope }
const activeSessions = new Set();

function getPublicOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `${HOST}:${PORT}`).split(',')[0].trim();
  const scheme = host.startsWith('127.0.0.1') || host.startsWith('localhost') ? 'http' : (proto || 'https');
  return `${scheme}://${host}`;
}

function base64UrlSha256(str) {
  return crypto.createHash('sha256').update(str).digest('base64url');
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isBlockedRelativePath(relPosix) {
  const parts = relPosix.split('/').filter(Boolean);
  for (const part of parts) {
    if (IGNORED_DIRS.has(part)) return true;
  }
  const base = parts[parts.length - 1] || '';
  for (const re of BLOCKED_FILE_PATTERNS) {
    if (re.test(base)) return true;
  }
  return false;
}

function resolveSafePath(relInput = '') {
  const cleaned = String(relInput || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(WORKSPACE_ROOT, cleaned);
  if (resolved !== WORKSPACE_ROOT && !resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Access denied: path escapes workspace root.');
  }
  const relPosix = path.relative(WORKSPACE_ROOT, resolved).replace(/\\/g, '/');
  if (relPosix && isBlockedRelativePath(relPosix)) {
    throw new Error(`Access denied: '${relPosix}' is protected or excluded.`);
  }
  return { resolved, relPosix };
}

function runGitSafe(args) {
  return execFileSync('git', args, {
    cwd: WORKSPACE_ROOT,
    encoding: 'utf-8',
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  });
}

function walkFiles(dirAbs, results, maxResults, filterRe) {
  if (results.length >= maxResults) return;
  let entries;
  try {
    entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of entries) {
    if (results.length >= maxResults) break;
    const full = path.join(dirAbs, ent.name);
    const rel = path.relative(WORKSPACE_ROOT, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      if (IGNORED_DIRS.has(ent.name)) continue;
      walkFiles(full, results, maxResults, filterRe);
    } else if (ent.isFile()) {
      if (isBlockedRelativePath(rel)) continue;
      if (filterRe && !filterRe.test(rel)) continue;
      const st = fs.statSync(full);
      results.push({ path: rel, bytes: st.size, mtime: st.mtime.toISOString() });
    }
  }
}

const TOOLS = [
  {
    name: 'get_project_overview',
    description:
      'Get real-time workspace status for Kalain Chronicle (d:\\西幻冒险): git branch, latest commits, git tags, git status -s, and handoff snapshot timestamp.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_files',
    description:
      'List files inside the Kalain Chronicle workspace (read-only; excludes node_modules, .git, dist, .env).',
    inputSchema: {
      type: 'object',
      properties: {
        subdir: { type: 'string', description: 'Optional relative subdirectory, e.g. "src/engine", "data", "src/ui/workspace".' },
        pattern: { type: 'string', description: 'Optional case-insensitive substring or regex filter on relative path.' },
        max_results: { type: 'integer', description: 'Max files to return (default 120, max 400).', minimum: 1, maximum: 400 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'read_file',
    description:
      'Read a text/code/JSON/Markdown file from d:\\西幻冒险 with optional 1-based line range. Automatically blocks .env and secret files.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative path, e.g. "src/engine/combat/engine.ts" or "data/entities/classes.json".' },
        start_line: { type: 'integer', description: '1-based start line (default 1).', minimum: 1 },
        end_line: { type: 'integer', description: '1-based inclusive end line (max 600 lines per call).', minimum: 1 },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'search_text',
    description: 'Search text (substring or regex) across source, data, lore, scripts, and tests in d:\\西幻冒险.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string or regex pattern.' },
        subdir: { type: 'string', description: 'Optional relative directory to narrow search.' },
        regex: { type: 'boolean', description: 'Treat query as regular expression (default false).' },
        max_matches: { type: 'integer', description: 'Max matching lines (default 50, max 150).', minimum: 1, maximum: 150 },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'git_diff',
    description: 'Inspect real-time git status and git diff in d:\\西幻冒险 for auditing GPT code changes.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Optional workspace-relative file or folder path to narrow diff.' },
        staged: { type: 'boolean', description: 'Inspect staged diff (--cached) instead of working tree diff (default false).' },
        stat_only: { type: 'boolean', description: 'Return only --stat summary (default false).' },
        max_chars: { type: 'integer', description: 'Max characters to return (default 45000, max 90000).', minimum: 1000, maximum: 90000 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'git_log',
    description: 'View recent git commits and tags in d:\\西幻冒险.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: 'Number of commits to return (default 10, max 30).', minimum: 1, maximum: 30 },
        include_stat: { type: 'boolean', description: 'Include file change stats per commit (default false).' },
      },
      additionalProperties: false,
    },
  },
];

function executeTool(name, args = {}) {
  switch (name) {
    case 'get_project_overview': {
      const branch = runGitSafe(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
      const log = runGitSafe(['log', '-n', '6', '--format=%h | %ai | %D | %s']).trim();
      const tags = runGitSafe(['tag', '-l', '--sort=-creatordate']).trim().split('\n').slice(0, 15).join(', ');
      const status = runGitSafe(['status', '-s']).trim() || '(clean working tree)';
      const handoffPath = path.join(WORKSPACE_ROOT, 'KALAIN_HANDOFF_UNIFIED.md');
      let handoffInfo = 'Not found';
      if (fs.existsSync(handoffPath)) {
        const st = fs.statSync(handoffPath);
        handoffInfo = `${(st.size / 1024).toFixed(1)} KB, updated ${st.mtime.toISOString()}`;
      }
      return [
        `Workspace: ${WORKSPACE_ROOT}`,
        `Branch: ${branch}`,
        `Handoff Archive: KALAIN_HANDOFF_UNIFIED.md (${handoffInfo})`,
        `Recent Tags: ${tags}`,
        `\n--- Recent Commits ---\n${log}`,
        `\n--- git status -s ---\n${status}`,
      ].join('\n');
    }

    case 'list_files': {
      const { resolved } = resolveSafePath(args.subdir || '');
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
        throw new Error(`Directory not found: ${args.subdir || '.'}`);
      }
      const maxResults = Math.min(400, Math.max(1, Number(args.max_results || 120)));
      let filterRe = null;
      if (args.pattern) {
        try {
          filterRe = new RegExp(String(args.pattern), 'i');
        } catch {
          filterRe = new RegExp(String(args.pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        }
      }
      const results = [];
      walkFiles(resolved, results, maxResults, filterRe);
      const lines = results.map((r) => `${r.path} (${(r.bytes / 1024).toFixed(1)} KB)`);
      return `Found ${results.length} file(s)${results.length >= maxResults ? ' (capped)' : ''}:\n${lines.join('\n')}`;
    }

    case 'read_file': {
      if (!args.path || typeof args.path !== 'string') throw new Error('Missing required parameter: path');
      const { resolved, relPosix } = resolveSafePath(args.path);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error(`File not found: ${relPosix}`);
      const ext = path.extname(resolved).toLowerCase();
      const base = path.basename(resolved);
      if (ext && !TEXT_EXTENSIONS.has(ext) && !base.startsWith('.git')) {
        const st = fs.statSync(resolved);
        return `Binary/non-text file '${relPosix}' (${(st.size / 1024).toFixed(1)} KB, updated ${st.mtime.toISOString()}).`;
      }
      const raw = fs.readFileSync(resolved, 'utf-8');
      const allLines = raw.split(/\r?\n/);
      const totalLines = allLines.length;
      const start = Math.max(1, Number(args.start_line || 1));
      const requestedEnd = args.end_line ? Number(args.end_line) : start + 399;
      const end = Math.min(totalLines, Math.max(start, Math.min(requestedEnd, start + 599)));
      const slice = allLines.slice(start - 1, end);
      let body = slice.map((line, i) => `${start + i}: ${line}`).join('\n');
      const MAX_BYTES = 58000;
      let truncated = false;
      if (Buffer.byteLength(body, 'utf-8') > MAX_BYTES) {
        body = body.slice(0, MAX_BYTES) + '\n... [truncated due to 58KB per-call limit; narrow start_line/end_line]';
        truncated = true;
      }
      return `FILE: ${relPosix} (showing lines ${start}-${end} of ${totalLines}${truncated ? ', truncated' : ''})\n---\n${body}`;
    }

    case 'search_text': {
      const query = String(args.query || '');
      if (!query) throw new Error('Missing required parameter: query');
      const { resolved } = resolveSafePath(args.subdir || '');
      const maxMatches = Math.min(150, Math.max(1, Number(args.max_matches || 50)));
      const matcher = args.regex
        ? new RegExp(query, 'i')
        : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const files = [];
      walkFiles(resolved, files, 800, null);
      const matches = [];
      for (const f of files) {
        if (matches.length >= maxMatches) break;
        const ext = path.extname(f.path).toLowerCase();
        if (!TEXT_EXTENSIONS.has(ext)) continue;
        if (f.path === 'KALAIN_HANDOFF_UNIFIED.md' || f.path === 'PROJECT_KERNEL_SUMMARY.md') continue;
        if (f.bytes > 600 * 1024) continue;
        const abs = path.join(WORKSPACE_ROOT, f.path);
        const lines = fs.readFileSync(abs, 'utf-8').split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (matcher.test(lines[i])) {
            matches.push(`${f.path}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
            if (matches.length >= maxMatches) break;
          }
        }
      }
      if (!matches.length) return `No matches found for "${query}".`;
      return `Matches (${matches.length}${matches.length >= maxMatches ? ', capped' : ''}):\n${matches.join('\n')}`;
    }

    case 'git_diff': {
      const gitArgs = ['diff'];
      if (args.staged) gitArgs.push('--cached');
      if (args.stat_only) gitArgs.push('--stat');
      if (args.file_path) {
        const { relPosix } = resolveSafePath(args.file_path);
        gitArgs.push('--', relPosix);
      }
      const status = runGitSafe(['status', '-s']).trim();
      let diffOut = runGitSafe(gitArgs);
      const maxChars = Math.min(90000, Math.max(1000, Number(args.max_chars || 45000)));
      if (diffOut.length > maxChars) {
        diffOut = diffOut.slice(0, maxChars) + `\n... [diff truncated at ${maxChars} chars; pass file_path to inspect specific files]`;
      }
      return `--- git status -s ---\n${status || '(clean)'}\n\n--- git ${gitArgs.join(' ')} ---\n${diffOut || '(no diff)'}`;
    }

    case 'git_log': {
      const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
      const gitArgs = ['log', '-n', String(limit), '--format=%h | %ai | %D | %s'];
      if (args.include_stat) gitArgs.push('--stat');
      return runGitSafe(gitArgs).trim() || '(no commits)';
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function handleJsonRpcMessage(msg, reqHeaders) {
  const { jsonrpc, id, method, params } = msg || {};
  if (jsonrpc !== '2.0' || typeof method !== 'string') {
    return {
      status: 400,
      body: { jsonrpc: '2.0', id: id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' } },
    };
  }
  if (id === undefined) {
    return { status: 202, body: null };
  }
  if (method === 'initialize') {
    const clientVer = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(clientVer) ? clientVer : '2025-03-26';
    const sessionId = crypto.randomUUID();
    activeSessions.add(sessionId);
    console.log(`[MCP] initialize -> session=${sessionId} protocol=${protocolVersion} client=${params?.clientInfo?.name || 'unknown'}`);
    return {
      status: 200,
      headers: { 'Mcp-Session-Id': sessionId },
      body: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'kalain-chronicle-readonly-mcp', version: '1.1.0' },
          instructions:
            'Read-only MCP server jailed to d:\\西幻冒险 (Kalain Chronicle). Use get_project_overview, list_files, read_file, search_text, git_diff, and git_log to inspect live workspace code and audit GPT changes.',
        },
      },
    };
  }
  if (method === 'ping') {
    return { status: 200, body: { jsonrpc: '2.0', id, result: {} } };
  }
  if (method === 'tools/list') {
    console.log(`[MCP] tools/list (session=${reqHeaders['mcp-session-id'] || 'stateless'})`);
    return { status: 200, body: { jsonrpc: '2.0', id, result: { tools: TOOLS } } };
  }
  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    console.log(`[MCP] tools/call -> ${toolName} ${JSON.stringify(toolArgs).slice(0, 160)}`);
    try {
      const text = executeTool(toolName, toolArgs);
      return { status: 200, body: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: false } } };
    } catch (err) {
      const msgText = err instanceof Error ? err.message : String(err);
      console.warn(`[MCP] tool error (${toolName}): ${msgText}`);
      return { status: 200, body: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Error: ${msgText}` }], isError: true } } };
    }
  }
  return {
    status: 200,
    body: { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } },
  };
}

function readRequestBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders });
  res.end(JSON.stringify(obj));
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version');
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, WWW-Authenticate');
}

function validateBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const rec = accessTokens.get(token);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    accessTokens.delete(token);
    return null;
  }
  return rec;
}

function renderConsentHtml(params, errorMsg = '') {
  const hiddenInputs = [
    'client_id', 'redirect_uri', 'response_type', 'state', 'scope',
    'code_challenge', 'code_challenge_method', 'resource',
  ].map((k) => `<input type="hidden" name="${k}" value="${escapeHtml(params[k] || '')}" />`).join('\n');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>授权 Gemini 只读连接 — 卡莱恩编年史</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#14100d; color:#f2e6cf; font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif; padding:20px; }
  .card { width:min(440px,100%); background:#211a14; border:1px solid rgba(209,169,94,.42); border-radius:12px; padding:26px; box-shadow:0 20px 50px rgba(0,0,0,.55); }
  h1 { margin:0 0 8px; font-size:20px; color:#edd090; }
  p { margin:0 0 14px; font-size:14px; line-height:1.6; color:#cbbba0; }
  .meta { background:#18130f; border:1px solid rgba(209,169,94,.22); border-radius:8px; padding:12px; font-size:13px; margin-bottom:16px; }
  .meta div { margin:4px 0; word-break:break-all; }
  label { display:block; font-size:13px; color:#e7c986; margin-bottom:6px; font-weight:600; }
  input[type=text] { width:100%; box-sizing:border-box; padding:12px; border-radius:8px; border:1px solid rgba(209,169,94,.48); background:#130f0c; color:#fff7e6; font-size:20px; letter-spacing:6px; text-align:center; outline:none; }
  input[type=text]:focus { border-color:#edd090; }
  .err { color:#ff7b88; font-size:13px; margin:8px 0 0; }
  .actions { display:flex; gap:10px; margin-top:18px; }
  button { flex:1; padding:11px 16px; border-radius:8px; border:0; font-size:14px; font-weight:600; cursor:pointer; }
  .approve { background:#c9a259; color:#18120c; }
  .approve:hover { background:#e2be76; }
  .deny { background:#352b23; color:#d8c9b2; }
</style>
</head>
<body>
  <form class="card" method="POST" action="/oauth/authorize">
    <h1>授权 Gemini 只读访问本地工作区</h1>
    <p>请输入本地终端显示的 <strong>6 位配对码</strong>，允许 Gemini 通过 MCP 实时只读查看《卡莱恩编年史》源码与 <code>git diff</code>。</p>
    <div class="meta">
      <div><strong>工作区：</strong><code>${escapeHtml(WORKSPACE_ROOT)}</code></div>
      <div><strong>权限范围：</strong>严格只读（禁止写入 / 禁止读取 <code>.env</code> 与密钥）</div>
      <div><strong>客户端：</strong><code>${escapeHtml(params.client_id || 'gemini')}</code></div>
    </div>
    ${hiddenInputs}
    <label for="pin">6 位一次性配对码（见启动终端或聊天窗口）</label>
    <input id="pin" name="pin" type="text" inputmode="numeric" autocomplete="one-time-code" placeholder="请输入 6 位数字" autofocus required />
    ${errorMsg ? `<div class="err">${escapeHtml(errorMsg)}</div>` : ''}
    <div class="actions">
      <button type="submit" name="decision" value="deny" class="deny" formnovalidate>拒绝</button>
      <button type="submit" name="decision" value="approve" class="approve">确认授权连接</button>
    </div>
  </form>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);
  const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
  const origin = getPublicOrigin(req);

  console.log(`[HTTP] ${req.method} ${urlObj.pathname}${urlObj.search ? '?...' : ''}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Health check
  if (req.method === 'GET' && pathname === '/healthz') {
    sendJson(res, 200, { ok: true, workspace: WORKSPACE_ROOT });
    return;
  }

  // === RFC 9728 Protected Resource Metadata ===
  if (
    req.method === 'GET' &&
    (pathname === '/.well-known/oauth-protected-resource' ||
      pathname === '/.well-known/oauth-protected-resource/mcp')
  ) {
    sendJson(res, 200, {
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      bearer_methods_supported: ['header'],
      scopes_supported: ['read'],
    });
    return;
  }

  // === RFC 8414 Authorization Server Metadata (strict standard fields only) ===
  if (
    req.method === 'GET' &&
    (pathname === '/.well-known/oauth-authorization-server' ||
      pathname === '/.well-known/openid-configuration')
  ) {
    sendJson(res, 200, {
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: ['read'],
    });
    return;
  }

  // === RFC 7591 Dynamic Client Registration ===
  if (req.method === 'POST' && pathname === '/oauth/register') {
    try {
      const raw = await readRequestBody(req);
      const body = raw ? JSON.parse(raw) : {};
      const clientId = `dyn_${crypto.randomBytes(12).toString('hex')}`;
      const authMethod = body.token_endpoint_auth_method || 'none';
      const clientSecret = authMethod === 'none' ? undefined : crypto.randomBytes(24).toString('hex');
      const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
      const grantTypes = Array.isArray(body.grant_types) ? body.grant_types : ['authorization_code', 'refresh_token'];
      const responseTypes = Array.isArray(body.response_types) ? body.response_types : ['code'];

      const record = {
        client_id: clientId,
        ...(clientSecret ? { client_secret: clientSecret } : {}),
        client_id_issued_at: Math.floor(Date.now() / 1000),
        ...(clientSecret ? { client_secret_expires_at: 0 } : {}),
        client_name: body.client_name || 'Gemini MCP Client',
        redirect_uris: redirectUris,
        grant_types: grantTypes,
        response_types: responseTypes,
        token_endpoint_auth_method: authMethod,
      };
      registeredClients.set(clientId, record);
      console.log(`[OAuth] DCR registered client_id=${clientId} auth=${authMethod} redirects=${JSON.stringify(redirectUris)}`);
      sendJson(res, 201, record);
    } catch (err) {
      sendJson(res, 400, { error: 'invalid_client_metadata', error_description: String(err) });
    }
    return;
  }

  // === OAuth 2.1 Authorization Endpoint (GET consent page / POST decision) ===
  if (pathname === '/oauth/authorize' && req.method === 'GET') {
    const params = Object.fromEntries(urlObj.searchParams.entries());
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderConsentHtml(params));
    return;
  }

  if (pathname === '/oauth/authorize' && req.method === 'POST') {
    const raw = await readRequestBody(req);
    const form = Object.fromEntries(new URLSearchParams(raw).entries());
    const redirectUri = form.redirect_uri;
    if (!redirectUri) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Missing redirect_uri');
      return;
    }

    if (form.decision === 'deny') {
      const target = new URL(redirectUri);
      target.searchParams.set('error', 'access_denied');
      if (form.state) target.searchParams.set('state', form.state);
      res.writeHead(302, { Location: target.toString() });
      res.end();
      return;
    }

    if ((form.pin || '').trim() !== PAIRING_PIN) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(renderConsentHtml(form, '配对码错误，请核对本地终端显示的 6 位数字。'));
      return;
    }

    const code = crypto.randomBytes(24).toString('hex');
    authCodes.set(code, {
      client_id: form.client_id || STATIC_CLIENT_ID,
      redirect_uri: redirectUri,
      code_challenge: form.code_challenge || '',
      code_challenge_method: form.code_challenge_method || '',
      scope: form.scope || 'read',
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    console.log(`[OAuth] Authorized! Issuing code for client=${form.client_id}`);
    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    if (form.state) target.searchParams.set('state', form.state);
    res.writeHead(302, { Location: target.toString() });
    res.end();
    return;
  }

  // === OAuth 2.1 Token Endpoint ===
  if (pathname === '/oauth/token' && req.method === 'POST') {
    try {
      const raw = await readRequestBody(req);
      const ct = String(req.headers['content-type'] || '');
      const body = ct.includes('application/json')
        ? JSON.parse(raw || '{}')
        : Object.fromEntries(new URLSearchParams(raw).entries());

      // Extract Basic Auth client credentials if sent
      let clientId = body.client_id;
      let clientSecret = body.client_secret;
      const authHeader = req.headers.authorization || '';
      if (authHeader.startsWith('Basic ')) {
        const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf-8');
        const idx = decoded.indexOf(':');
        if (idx !== -1) {
          clientId = clientId || decodeURIComponent(decoded.slice(0, idx));
          clientSecret = clientSecret || decodeURIComponent(decoded.slice(idx + 1));
        }
      }

      const grantType = body.grant_type;
      if (grantType === 'authorization_code') {
        const rec = authCodes.get(body.code);
        if (!rec || Date.now() > rec.expiresAt) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid or expired authorization code' });
          return;
        }
        authCodes.delete(body.code);

        if (rec.redirect_uri && body.redirect_uri && rec.redirect_uri !== body.redirect_uri) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'redirect_uri mismatch' });
          return;
        }
        if (rec.code_challenge) {
          if (!body.code_verifier) {
            sendJson(res, 400, { error: 'invalid_grant', error_description: 'Missing code_verifier' });
            return;
          }
          const expected = rec.code_challenge_method === 'plain'
            ? body.code_verifier
            : base64UrlSha256(body.code_verifier);
          if (expected !== rec.code_challenge) {
            sendJson(res, 400, { error: 'invalid_grant', error_description: 'PKCE code_verifier mismatch' });
            return;
          }
        }

        const client = registeredClients.get(rec.client_id);
        if (client?.client_secret && clientSecret && client.client_secret !== clientSecret) {
          sendJson(res, 401, { error: 'invalid_client', error_description: 'Client secret mismatch' });
          return;
        }

        const accessToken = crypto.randomBytes(32).toString('hex');
        const refreshToken = crypto.randomBytes(32).toString('hex');
        const expiresIn = 86400;
        accessTokens.set(accessToken, { client_id: rec.client_id, scope: rec.scope, expiresAt: Date.now() + expiresIn * 1000 });
        refreshTokens.set(refreshToken, { client_id: rec.client_id, scope: rec.scope });
        console.log(`[OAuth] Issued Bearer token for client=${rec.client_id}`);
        sendJson(res, 200, {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: refreshToken,
          scope: rec.scope,
        });
        return;
      }

      if (grantType === 'refresh_token') {
        const rec = refreshTokens.get(body.refresh_token);
        if (!rec) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid refresh_token' });
          return;
        }
        const accessToken = crypto.randomBytes(32).toString('hex');
        const expiresIn = 86400;
        accessTokens.set(accessToken, { client_id: rec.client_id, scope: rec.scope, expiresAt: Date.now() + expiresIn * 1000 });
        console.log(`[OAuth] Refreshed Bearer token for client=${rec.client_id}`);
        sendJson(res, 200, {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: body.refresh_token,
          scope: rec.scope,
        });
        return;
      }

      sendJson(res, 400, { error: 'unsupported_grant_type' });
    } catch (err) {
      sendJson(res, 400, { error: 'invalid_request', error_description: String(err) });
    }
    return;
  }

  // === MCP Streamable HTTP Endpoint (/mcp) ===
  if (pathname !== '/mcp') {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  const tokenRec = validateBearerToken(req);
  if (!tokenRec) {
    // Crucial RFC 9728 trigger: tells Gemini to start OAuth 2.1 discovery & account linking!
    res.writeHead(401, {
      'Content-Type': 'application/json; charset=utf-8',
      'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="read"`,
    });
    res.end(JSON.stringify({ error: 'unauthorized', message: 'Bearer token required; discover OAuth via WWW-Authenticate.' }));
    return;
  }

  if (req.method === 'DELETE') {
    const sid = req.headers['mcp-session-id'];
    if (typeof sid === 'string') activeSessions.delete(sid);
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET') {
    res.writeHead(405, { Allow: 'POST, DELETE, OPTIONS', 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method Not Allowed: use POST for Streamable HTTP JSON-RPC' }));
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST, DELETE, OPTIONS' });
    res.end();
    return;
  }

  try {
    const raw = await readRequestBody(req);
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      const responses = [];
      let extraHeaders = {};
      for (const item of parsed) {
        const out = handleJsonRpcMessage(item, req.headers);
        if (out.headers) extraHeaders = { ...extraHeaders, ...out.headers };
        if (out.body !== null) responses.push(out.body);
      }
      if (responses.length === 0) {
        res.writeHead(202, extraHeaders);
        res.end();
      } else {
        sendJson(res, 200, responses, extraHeaders);
      }
      return;
    }

    const out = handleJsonRpcMessage(parsed, req.headers);
    const headers = { ...(out.headers || {}) };
    if (out.body === null) {
      res.writeHead(out.status, headers);
      res.end();
    } else {
      sendJson(res, out.status, out.body, headers);
    }
  } catch {
    sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }
});

server.listen(PORT, HOST, () => {
  console.log('============================================================');
  console.log('[Kalain Read-Only MCP + OAuth 2.1 Server] Listening');
  console.log(`  Workspace     : ${WORKSPACE_ROOT}`);
  console.log(`  Local MCP     : http://${HOST}:${PORT}/mcp`);
  console.log(`  Pairing PIN   : ${PAIRING_PIN}`);
  console.log(`  Static Client : ${STATIC_CLIENT_ID} / ${STATIC_CLIENT_SECRET}`);
  console.log('============================================================');
});
