/*
 * embed_fbx.js  —  PHẦN CƠ HỌC, KHÔNG CẦN AGENT/LLM.
 * --------------------------------------------------------------------------
 * Nhúng các file khai báo trong <srcDir>/asset_map.json thành base64 -> sinh ra
 * assets_fbx.js dạng:
 *     window.FBX = { <key>: base64, ... };
 *     window.FBX_TEX = { <key>: data URI, ... };
 *
 * Trong game, FBXLoader nạp trực tiếp trong browser (KHÔNG convert GLB,
 * KHÔNG cần Python). Cách decode phía game (tham khảo, đặt trong game_core.js):
 *
 *     function loadFBX(b64){
 *       const bin = atob(b64);
 *       const buf = new ArrayBuffer(bin.length);
 *       const view = new Uint8Array(buf);
 *       for (let i=0;i<bin.length;i++) view[i] = bin.charCodeAt(i) & 0xff;
 *       return new THREE.FBXLoader().parse(buf, '');   // FBX ASCII vẫn parse OK
 *     }
 *
 * CÁCH CHẠY:
 *     node embed_fbx.js "<thư-mục-chứa-fbx>" "<đường-dẫn-assets_fbx.js-output>"
 * Ví dụ:
 *     node embed_fbx.js "$ASSETS" "$SRC/assets_fbx.js"
 * --------------------------------------------------------------------------
 */
'use strict';
const fs = require('fs');
const path = require('path');

// <srcDir>/asset_map.json (riêng từng demo): { "fbx": {key: tên file}, "textures": [key] }
//   fbx      : key trong window.FBX -> tên file .fbx.
//   textures : các key tìm <key>.png/.jpg/.jpeg; tách riêng khỏi fbx vì có texture
//              không có .fbx đi kèm.
const TEX_EXTS = ['.png', '.jpg', '.jpeg'];
const TEX_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

function main() {
  const srcDir = process.argv[2];
  const outFile = process.argv[3];
  if (!srcDir || !outFile) {
    console.error('Dùng: node embed_fbx.js "<thư-mục-fbx>" "<output assets_fbx.js>"');
    process.exit(1);
  }

  // Đọc bảng asset của demo; thiếu/hỏng -> exit 1 trước khi ghi output.
  const assetMapPath = path.join(srcDir, 'asset_map.json');
  let assetMap;
  try {
    assetMap = JSON.parse(fs.readFileSync(assetMapPath, 'utf8'));
    if (!assetMap || typeof assetMap !== 'object') throw new Error('nội dung không phải object');
  } catch (error) {
    console.error(`LỖI: không đọc được ${assetMapPath}: ${error.message}`);
    console.error('Ví dụ format: { "fbx": { "hero": "HeroKuLou.fbx" }, "textures": ["hero", "floor"] }');
    process.exit(1);
  }
  const fbxFiles = assetMap.fbx || {};
  const textureKeys = assetMap.textures || [];

  const out = {};
  let totalBytes = 0;
  for (const [key, fname] of Object.entries(fbxFiles)) {
    const fpath = path.join(srcDir, fname);
    if (!fs.existsSync(fpath)) {
      console.warn(`  - ${key.padEnd(14)} THIẾU: ${fname} (bỏ qua, game dùng primitive fallback)`);
      continue;
    }
    const buf = fs.readFileSync(fpath);
    out[key] = buf.toString('base64');
    totalBytes += buf.length;
    console.log(`  + ${key.padEnd(14)} <- ${fname}  (${(buf.length/1024).toFixed(0)} KB)`);
  }

  const outTex = {};
  let totalTexBytes = 0;
  for (const key of textureKeys) {
    let found = null, ext = null;
    for (const e of TEX_EXTS) {
      const p = path.join(srcDir, key + e);
      if (fs.existsSync(p)) { found = p; ext = e; break; }
    }
    if (!found) continue;
    const buf = fs.readFileSync(found);
    outTex[key] = `data:${TEX_MIME[ext]};base64,${buf.toString('base64')}`;
    totalTexBytes += buf.length;
    console.log(`  + tex ${key.padEnd(10)} <- ${path.basename(found)}  (${(buf.length/1024).toFixed(0)} KB)`);
  }

  // Sinh file JS. Mỗi base64 nằm trên 1 dòng để dễ diff/đọc.
  let js = '/* AUTO-GENERATED bởi embed_fbx.js — KHÔNG sửa tay. */\n';
  js += 'window.FBX = {\n';
  for (const key of Object.keys(out)) {
    js += `  ${key}: ${JSON.stringify(out[key])},\n`;
  }
  js += '};\n';
  js += 'window.FBX_TEX = {\n';
  for (const key of Object.keys(outTex)) {
    js += `  ${key}: ${JSON.stringify(outTex[key])},\n`;
  }
  js += '};\n';

  fs.writeFileSync(outFile, js, 'utf8');
  console.log(`\nĐÃ GHI: ${outFile}`);
  console.log(`Tổng FBX gốc: ${(totalBytes/1024/1024).toFixed(2)} MB | Tổng texture gốc: ${(totalTexBytes/1024/1024).toFixed(2)} MB | assets_fbx.js: ${(js.length/1024/1024).toFixed(2)} MB`);
}

main();
