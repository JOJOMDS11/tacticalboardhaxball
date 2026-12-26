const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');

(() => {
  const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const sitemap = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
  const productionEnv = fs.readFileSync(path.join(root, '.env.production'), 'utf8');
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  const netlify = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  const rooms = fs.readFileSync(path.join(root, 'server/rooms-server.js'), 'utf8');
  const analytics = fs.readFileSync(path.join(root, 'netlify/functions/gSheetsAnalytics.cjs'), 'utf8');
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/hbr2-replay-build.yml'), 'utf8');
  const dependabot = fs.readFileSync(path.join(root, '.github/dependabot.yml'), 'utf8');
  const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const nvmrc = fs.readFileSync(path.join(root, '.nvmrc'), 'utf8');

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

  // No content-publishing/admin module remains.
  assert.doesNotMatch(source, /postsManager|loadPublicPosts|addPost\(|ContentManager|authenticatePostsAdmin|addTutorial|publicTutorialsList|GOOGLE_SHEETS_API_URL/i);
  assert.doesNotMatch(html, /tutorials-container|login-form|admin-panel|content-list|content-item|data-tab="loja"|id="loja-tab"/i);
  assert.ok(!fs.existsSync(path.join(root, 'netlify/functions/postsManager.cjs')), 'the obsolete publishing API must be deleted');
  assert.ok(!fs.existsSync(path.join(root, 'public/guides.html')), 'the obsolete tutorials page must be deleted');
  assert.doesNotMatch(envExample + readme + security, /POSTS_ADMIN_SECRET|POSTS_ADMIN_ALLOWED_ORIGINS|postsManager/i);
  assert.ok(!fs.existsSync(path.join(root, 'netlify/functions/gSheetsProxy.cjs')), 'obsolete unrestricted Google Apps Script proxy must be removed');
  assert.ok(!fs.existsSync(path.join(root, 'netlify/functions/visitor-counter.cjs')), 'obsolete non-persistent visitor counter must be removed');
  assert.ok(!fs.existsSync(path.join(root, 'netlify/functions/counter.json')), 'obsolete local counter data must be removed');
  assert.match(analytics, /MAX_VISITS_PER_IP = 30/, 'Google Sheets analytics must apply a best-effort per-IP limit');
  assert.match(analytics, /statusCode: 429/, 'analytics abuse must receive HTTP 429');
  assert.doesNotMatch(sitemap, /guides\.html/, 'the deleted tutorials page must leave the sitemap');

  // Keep the solo board, Twitch, HBR2 replay analyzer and the official YouTube channel link.
  for (const required of ['data-tab="tactical"', 'data-tab="stream"', 'data-tab="replays"', 'data-tab="videos"', 'class="stream-embed"', 'https://www.youtube.com/@jojohaxball']) {
    assert.ok(html.includes(required), 'missing retained feature: ' + required);
  }
  assert.match(source, /new URL\('https:\/\/player\.twitch\.tv\/'\)/, 'Twitch player must remain enabled');
  assert.match(source, /searchParams\.set\('channel', 'jphmdx'\)/, 'the existing Twitch channel must remain configured');
  assert.match(html, /data-tab="stream"[^>]*>Twitch<\/button>/, 'the Twitch tab must be clearly labelled');
  assert.match(html, /data-tab="videos"[^>]*>YouTube<\/button>/, 'the YouTube tab must be clearly labelled');

  assert.doesNotMatch(source + envExample, /VITE_ADMIN_PASSWORD/, 'admin passwords must never be shipped as Vite variables');
  assert.doesNotMatch(source, /MERCADOPAGO_ACCESS_TOKEN|RESEND_API_KEY/, 'private server secrets must never ship in frontend code');
  assert.match(gitignore, /^node_modules\/$/m, 'node_modules must be ignored');
  assert.match(gitignore, /^\.npmrc$/m, 'local npm auth configuration must be ignored');
  assert.match(productionEnv, /^VITE_ROOMS_API_URL=https:\/\//m, 'the public production env file may contain only the public rooms URL');
  assert.doesNotMatch(productionEnv, /^(?!VITE_ROOMS_API_URL=)[A-Z][A-Z0-9_]*=/m, 'no other environment variables may be committed in .env.production');
  assert.match(gitignore, /^\.env\.\*$/m, 'local env variants must be ignored');
  assert.match(gitignore, /^!\.env\.production$/m, 'only the intentional public production endpoint stays tracked');
  assert.doesNotMatch(rooms, /ROOMS_ALLOWED_ORIGINS \|\| '\*'/, 'room server must not default to wildcard CORS');
  assert.match(rooms, /DEFAULT_ALLOWED_ORIGINS/, 'room server must have an explicit production origin allowlist');
  const service = fs.readFileSync(path.join(root, 'deploy/jojo-haxball-rooms.service.example'), 'utf8');
  const resourceDeploy = fs.readFileSync(path.join(root, 'deploy/apply-rooms-resource-limits.sh'), 'utf8');
  const runtimeDeploy = fs.readFileSync(path.join(root, 'deploy/update-rooms-runtime.sh'), 'utf8');
  const hbr2Activation = fs.readFileSync(path.join(root, 'scripts/ativar-robos-hbr2.sh'), 'utf8');
  assert.match(runtimeDeploy, /sleep 2[\s\S]*?systemctl restart/, 'runtime deploy must allow persistence to flush before restart');
  assert.match(runtimeDeploy, /apply-rooms-resource-limits\.sh/, 'runtime deploy must install the resource limits helper');
  assert.match(resourceDeploy, /rollback\(\)/, 'resource-limit deployment must restore the previous drop-in on failure');
  assert.match(resourceDeploy, /sleep 2/, 'room persistence debounce must flush before service restart');
  assert.match(resourceDeploy, /Nenhum dado de sala foi removido/);
  assert.ok(hbr2Activation.includes('HBR2_LIMITS_FILE="$HBR2_LIMITS_DIR/zzzz-hbr2-neural-resource-limits.conf"'), 'Neural must receive its own persistent systemd resource drop-in');
  assert.ok(hbr2Activation.includes('CPUQuota=80%'), 'Neural CPU cap must match the 80% operating policy');
  assert.ok(hbr2Activation.includes('MemoryMax=420M'), 'Neural memory cap must match the 420 MiB operating policy');
  assert.ok(hbr2Activation.includes('systemctl set-property --runtime "$HBR2_SERVICE" CPUQuota=80% MemoryMax=420M'), 'the Neural resource limits must apply immediately without restarting a worker that may be consuming the queue');
  assert.ok(hbr2Activation.includes('NEURAL_CPU_QUOTA') && hbr2Activation.includes('800000'), 'activation must verify the effective 80% CPU property');
  assert.ok(hbr2Activation.includes('NEURAL_MEMORY_MAX') && hbr2Activation.includes('440401920'), 'activation must verify the effective 420 MiB memory property');
  for (const directive of ['MemoryHigh=192M','MemoryMax=256M','CPUQuota=100%','TasksMax=64','LimitNOFILE=256']) {
    assert.ok(service.includes(directive), 'systemd service template must enforce ' + directive);
  }
  assert.match(rooms, /'X-Frame-Options': 'DENY'/, 'room API responses must prevent framing');
  assert.match(netlify, /X-Content-Type-Options = "nosniff"/);
  assert.match(netlify, /frame-ancestors 'none'/);
  assert.match(netlify, /Strict-Transport-Security/);
  assert.match(netlify, /NODE_VERSION = "24"/, 'Netlify builds must use Node 24');
  assert.equal(nvmrc.trim(), '24', 'local and CI Node versions must align');
  assert.match(dependabot, /package-ecosystem: npm/, 'Dependabot must monitor npm dependencies');
  assert.match(dependabot, /package-ecosystem: github-actions/, 'Dependabot must monitor GitHub Actions');
  assert.match(dependabot, /interval: weekly/g, 'dependency updates must run weekly');
  assert.ok(packageLock.packages['node_modules/vite'].version.startsWith('7.'), 'Vite must stay on the vetted major line');
  assert.ok(packageLock.packages['node_modules/rollup'].version.startsWith('4.'), 'Rollup must stay on the compatible major line');
  assert.ok(workflow.includes('npm audit'), 'CI must run the full npm audit');
  assert.match(workflow, /permissions:\s+contents: read/, 'CI must use minimum repository permissions');
  assert.match(workflow, /persist-credentials: false/, 'CI must not leave the checkout token in Git config');

  process.stdout.write('Security hardening and feature-removal tests passed.\n');
})();
