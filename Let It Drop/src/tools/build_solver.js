/* =============================================================================
 * build_solver.js — gộp solver cát GỐC của SandScratch_Playable (TypeScript thuần)
 * thành 1 script global: src/sand_solver.js -> window.SandSolver
 *
 *   node tools/build_solver.js
 *
 * Nguồn: src/solver_src/ (bản copy từ repo; mọi chỗ sửa có comment "LETITDROP").
 * Chỉ bỏ type (module.stripTypeScriptTypes) + đổi import/export; không đổi toán.
 * Mỗi file nằm trong 1 function riêng vì các file trùng tên biến module (_p, _v, _span...).
 * ========================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), { stripTypeScriptTypes } = require('module');
const SRC = path.join(__dirname, '..', 'solver_src'), OUT = path.join(__dirname, '..', 'sand_solver.js');
// thứ tự = thứ tự phụ thuộc
const FILES = ['solver/pool', 'solver/neighborGrid', 'solver/sdfWalls', 'solver/occupancy', 'solver/integrate', 'solver/ccd',
  'solver/contact', 'solver/step', 'solver/swipeBatch', 'game/SandTuning', 'game/SdfBuild'];

let out = '/* AUTO-GENERATED bởi tools/build_solver.js từ src/solver_src/ — KHÔNG sửa tay. */\n' +
  '(function (root) {\n\'use strict\';\nvar M = {};\n';
for (const f of FILES) {
  let js = stripTypeScriptTypes(fs.readFileSync(path.join(SRC, f + '.ts'), 'utf8').replace(/\r\n/g, '\n'), { mode: 'strip' });
  const names = [];
  js = js.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';/gm, (m, list, from) => {
    const dep = path.posix.join(path.posix.dirname(f), from);
    if (!FILES.includes(dep)) throw new Error(f + ': thiếu ' + dep);
    const ids = list.split(',').map(s => s.trim()).filter(Boolean);
    return ids.length ? 'const { ' + ids.join(', ') + ' } = M[' + JSON.stringify(dep) + '];' : '';
  });
  js = js.replace(/^((?:\/\*[^\n]*?\*\/ )?)export (function|const|class|let) (\w+)/gm, (m, c, kind, name) => { names.push(name); return c + kind + ' ' + name; });
  js = js.replace(/^import .*$/gm, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  const left = js.match(/^\s*(import|export)\b.*$/m); if (left) throw new Error(f + ': còn sót ' + left[0]);
  out += '\n/* ==== ' + f + '.ts ==== */\nM[' + JSON.stringify(f) + '] = (function () {\n' + js.trim() + '\nreturn { ' + names.join(', ') + ' };\n})();\n';
}
out += '\nvar api = {}; Object.keys(M).forEach(function (k) { Object.assign(api, M[k]); });\n' +
  'root.SandSolver = api;\nif (typeof module !== \'undefined\' && module.exports) module.exports = api;\n})(typeof window !== \'undefined\' ? window : globalThis);\n';
fs.writeFileSync(OUT, out, 'utf8');
console.log('OK: ' + OUT + ' (' + Math.round(out.length / 1024) + ' KB, ' + FILES.length + ' file .ts)');
