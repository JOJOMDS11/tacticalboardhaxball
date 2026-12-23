const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const tempFile = path.join(os.tmpdir(), 'jojo-posts-security-' + process.pid + '.json');
process.env.POSTS_ADMIN_SECRET = 'test-only-secret-with-more-than-thirty-two-characters';
process.env.POSTS_STORE_PATH = tempFile;
const { handler } = require(path.join(root, 'netlify/functions/postsManager.cjs'));

function event(httpMethod, body = {}, options = {}) {
  const headers = {};
  if (options.origin !== undefined) headers.origin = options.origin;
  if (options.cookie) headers.cookie = options.cookie;
  if (options.ip) headers['x-nf-client-connection-ip'] = options.ip;
  return {
    httpMethod,
    headers,
    body: httpMethod === 'POST' ? JSON.stringify(body) : '',
    queryStringParameters: options.query || {}
  };
}

(async () => {
  const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  const productionEnv = fs.readFileSync(path.join(root, '.env.production'), 'utf8');
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  const netlify = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  const rooms = fs.readFileSync(path.join(root, 'server/rooms-server.js'), 'utf8');
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/hbr2-replay-build.yml'), 'utf8');
  const dependabot = fs.readFileSync(path.join(root, '.github/dependabot.yml'), 'utf8');
  const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const manager = fs.readFileSync(path.join(root, 'netlify/functions/postsManager.cjs'), 'utf8');
  const nvmrc = fs.readFileSync(path.join(root, '.nvmrc'), 'utf8');

  // Scan tracked text files for common real credential formats. Print filenames only.
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, maxBuffer: 8 * 1024 * 1024 })
    .toString('utf8').split('\0').filter(Boolean);
  const secretPatterns = [
    ['AWS access key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
    ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
    ['npm access token', /\bnpm_[A-Za-z0-9]{36,}\b/],
    ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
    ['Mercado Pago access token', /\bAPP_USR-[A-Za-z0-9_-]{20,}\b/],
    ['Resend API key', /\bre_[A-Za-z0-9_-]{30,}\b/],
    ['Stripe live secret', /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/],
    ['Private key block', /-----BEGIN (?:(?:RSA|DSA|EC|OPENSSH|ENCRYPTED) )?PRIVATE KEY-----/]
  ];
  const scannable = tracked.filter(file =>
    /\.(?:js|mjs|cjs|html|json|sh|gs|md|txt|toml|yml|yaml|conf|example|gitignore)$/i.test(file) ||
    file.startsWith('.env') || file === '.npmrc'
  );
  const exposed = [];
  for (const file of scannable) {
    const filePath = path.join(root, file);
    let stat;
    try { stat = fs.statSync(filePath); } catch (_) { continue; }
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    for (const [kind, pattern] of secretPatterns) {
      if (pattern.test(content)) exposed.push({ file, kind });
    }
  }
  assert.deepEqual(exposed, [], 'tracked repository files must not contain common live credential formats');

  assert.doesNotMatch(source + envExample, /VITE_ADMIN_PASSWORD/, 'admin password must never be shipped as a Vite variable');
  assert.match(source, /credentials: 'same-origin'/, 'admin requests must rely on same-origin cookies');
  const addPostSource = source.slice(source.indexOf('async function addPost'), source.indexOf('// Inicialização das abas de vídeos e tutoriais'));
  assert.ok(addPostSource.length > 0, 'admin publication helper must exist');
  assert.doesNotMatch(addPostSource, /URLSearchParams|[?&]secret=/, 'admin credentials must not be sent in URL query strings');
  assert.match(gitignore, /^node_modules\/$/m, 'node_modules must be ignored');
  assert.match(gitignore, /^\.npmrc$/m, 'local npm auth configuration must be ignored');
  assert.match(productionEnv, /^VITE_ROOMS_API_URL=https:\/\//m, 'the public production env file may contain only the public rooms URL');
  assert.doesNotMatch(productionEnv, /^(?!VITE_ROOMS_API_URL=)[A-Z][A-Z0-9_]*=/m, 'no other environment variables may be committed in .env.production');
  assert.match(gitignore, /^\.env\.\*$/m, 'local env variants must be ignored');
  assert.match(gitignore, /^!\.env\.production$/m, 'only the intentional public production endpoint env file stays tracked');
  assert.doesNotMatch(rooms, /ROOMS_ALLOWED_ORIGINS \|\| '\*'/, 'room server must not default to wildcard CORS');
  assert.match(rooms, /DEFAULT_ALLOWED_ORIGINS/, 'room server must have an explicit production origin allowlist');
  assert.match(rooms, /'X-Frame-Options': 'DENY'/, 'room API responses must prevent framing');
  assert.match(netlify, /X-Content-Type-Options = "nosniff"/);
  assert.match(netlify, /frame-ancestors 'none'/);
  assert.match(netlify, /Strict-Transport-Security/);
  assert.match(netlify, /NODE_VERSION = "24"/, 'Netlify builds must use Node 24');
  assert.equal(nvmrc.trim(), '24', 'local and CI Node versions must align');
  assert.match(manager, /x-nf-client-connection-ip/);
  assert.doesNotMatch(manager, /header\\(event, 'x-forwarded-for'\\)/, 'rate limits must not trust spoofable forwarded IP headers');
  assert.match(manager, /POSTS_ADMIN_SECRET/, 'admin secret must be read only by the server function');
  assert.doesNotMatch(source, /POSTS_ADMIN_SECRET|MERCADOPAGO_ACCESS_TOKEN|RESEND_API_KEY/, 'private server secrets must never ship in frontend code');
  assert.match(dependabot, /package-ecosystem: npm/, 'Dependabot must monitor npm dependencies');
  assert.match(dependabot, /package-ecosystem: github-actions/, 'Dependabot must monitor GitHub Actions');
  assert.match(dependabot, /interval: weekly/g, 'dependency updates must run weekly');
  assert.match(packageLock.packages['node_modules/vite'].version, /^7\./, 'Vite must stay on the maintained major line');
  assert.match(packageLock.packages['node_modules/rollup'].version, /^4\./, 'Rollup must stay on the compatible major line');
  assert.match(workflow, /npm audit(?:\\s|$)/, 'CI must fail on all npm audit findings');
  assert.match(workflow, /permissions:\s+contents: read/, 'CI must use minimum repository permissions');
  assert.match(workflow, /persist-credentials: false/, 'CI must not leave the checkout token in Git config');
  assert.match(manager, /HttpOnly; Secure; SameSite=Strict/, 'admin session cookie must use secure attributes');
  assert.match(manager, /timingSafeEqual/, 'admin password and session comparisons must use constant-time comparison');
  assert.match(manager, /SESSION_TTL_SECONDS = 30 \* 60/, 'admin session must expire after 30 minutes');

  const badOrigin = await handler(event('POST', { action: 'login', password: process.env.POSTS_ADMIN_SECRET }, {
    origin: 'https://evil.example', ip: '192.0.2.1'
  }));
  assert.equal(badOrigin.statusCode, 403, 'admin login must reject untrusted web origins');

  const login = await handler(event('POST', { action: 'login', password: 'wrong-password' }, {
    origin: 'https://haxballboard.netlify.app', ip: '192.0.2.2'
  }));
  assert.equal(login.statusCode, 401, 'incorrect admin password must be rejected');

  for (let attempt = 0; attempt < 6; attempt++) {
    const failedLogin = await handler(event('POST', { action: 'login', password: 'wrong-password' }, {
      origin: 'https://haxballboard.netlify.app', ip: '192.0.2.5'
    }));
    assert.equal(failedLogin.statusCode, 401, 'failed login attempts should remain unauthorized');
  }
  const rateLimitedLogin = await handler(event('POST', { action: 'login', password: process.env.POSTS_ADMIN_SECRET }, {
    origin: 'https://haxballboard.netlify.app', ip: '192.0.2.5'
  }));
  assert.equal(rateLimitedLogin.statusCode, 429, 'admin login must rate-limit repeated failed attempts');

  const anonymousWrite = await handler(event('POST', {
    tipo: 'tutorial', titulo: 'Tentativa', conteudo: 'sem sessão'
  }, { origin: 'https://haxballboard.netlify.app', ip: '192.0.2.3' }));
  assert.equal(anonymousWrite.statusCode, 401, 'anonymous users must not publish');

  const authenticated = await handler(event('POST', { action: 'login', password: process.env.POSTS_ADMIN_SECRET }, {
    origin: 'https://haxballboard.netlify.app', ip: '192.0.2.4'
  }));
  assert.equal(authenticated.statusCode, 200);
  const setCookie = authenticated.headers['Set-Cookie'];
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Strict/);
  assert.doesNotMatch(authenticated.body, /test-only-secret/, 'login response must never echo the password');
  const cookie = setCookie.split(';')[0];

  const publish = await handler(event('POST', {
    tipo: 'tutorial', titulo: 'Teste seguro', conteudo: 'Conteúdo publicado com sessão.', url: ''
  }, { origin: 'https://haxballboard.netlify.app', cookie, ip: '192.0.2.4' }));
  assert.equal(publish.statusCode, 200, 'valid HttpOnly session must authorize publishing');

  const unsafeUrl = await handler(event('POST', {
    tipo: 'video', titulo: 'URL perigosa', url: 'javascript:alert(1)'
  }, { origin: 'https://haxballboard.netlify.app', cookie, ip: '192.0.2.4' }));
  assert.equal(unsafeUrl.statusCode, 400, 'non-HTTP(S) URLs must be rejected');

  const list = await handler(event('GET', {}, { query: { tipo: 'tutorial' } }));
  assert.equal(list.statusCode, 200);
  assert.ok(JSON.parse(list.body).some(post => post.titulo === 'Teste seguro'), 'published posts remain publicly readable');

  const logout = await handler(event('POST', { action: 'logout' }, {
    origin: 'https://haxballboard.netlify.app', cookie, ip: '192.0.2.4'
  }));
  assert.equal(logout.statusCode, 200);
  assert.match(logout.headers['Set-Cookie'], /Max-Age=0/, 'logout must clear the admin cookie');

  try { fs.unlinkSync(tempFile); } catch (_) {}
  process.stdout.write('Security hardening tests passed.\n');
})().catch(error => {
  try { fs.unlinkSync(tempFile); } catch (_) {}
  process.stderr.write(error.stack + '\n');
  process.exitCode = 1;
});
