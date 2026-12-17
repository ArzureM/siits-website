const { execFileSync } = require('node:child_process');

for (const file of ['app.js', 'hero-mesh.mjs', 'scene-models.mjs', 'generate-visuals.mjs', 'build.mjs']) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}
execFileSync('python', ['-m', 'unittest', '-v'], { stdio: 'inherit' });
