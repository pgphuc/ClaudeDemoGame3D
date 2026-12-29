#!/usr/bin/env node
// =============================================================================
// run.js — chạy game.html bằng Chrome headless qua CDP: chụp screenshot + chạy test JS.
//
// 1) Một lần chạy:
//   [LV=N] [SIZE=WxH] [SW=1] node tools/run.js <html> <out.png> <waitMs> [test.js] [extra chrome args...]
//   In ra:  ready=true|false  /  shot=<png>  /  CODE_RESULT: {...} (khi có test.js)
//   Không test: chờ waitMs thật sau khi ready rồi chụp. Có test: chụp ~500ms sau khi test trả về (waitMs bỏ qua).
//
// 2) Cả bộ test (mỗi test 1 Chrome riêng, chạy song song):
//   node tools/run.js --suite <html> [--only win,lose] [--out <dir>] [--jobs N] [--tests <dir>]
//   Mặc định: mọi test_*.js cạnh run.js, jobs=4, out = thư mục mới trong temp.
//   PASS/FAIL lấy từ boolean `pass` (riêng test "win" nhận thêm `won`); không có thì DONE = chạy xong, KHÔNG có kết luận.
//   Exit 1 nếu có FAIL/ERROR/TIMEOUT.
//
// Env: LV -> window.__LV; SIZE (540x960); SW=1 -> GL phần mềm (mặc định GPU d3d11);
//      TIMEOUT giây mỗi lần chạy (100, phải nhỏ hơn timeout của lệnh Bash); SEED (1; SEED=off để tắt) — chỉ khi có test, Math.random
//      được seed (mulberry32) và seed lại ngay trước __runTest().
// window.__NOSHADOW=true luôn bật. Test tự được skipTut(), trừ khi file test đặt window.__KEEP_TUT=true.
// Không cần npm package (Node có sẵn WebSocket/fetch). Thư mục demo chỉ bị ghi đúng file png yêu cầu.
// =============================================================================
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SCREENSHOT_DELAY_AFTER_TEST_MS = 500;
const TIMEOUT_SECONDS = Number(process.env.TIMEOUT) || 100;
const [VIEWPORT_WIDTH, VIEWPORT_HEIGHT] = (process.env.SIZE || '540x960').split('x').map(Number);
const activeChromeSessions = new Set();   // {chromeProcess, profileDir} còn sống; cleanup khi thoát/SIGINT
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const toAbsolutePath = inputPath => path.resolve(inputPath.replace(/^\/([a-zA-Z])\//, '$1:/'));   // nhận cả /c/...

// Chạy TRONG TRANG (inject trước mọi script của game, qua toString). Báo về node qua binding __runnerReport.
function pageBootstrap(config) {
    if (window !== window.top) return;
    window.__NOSHADOW = true;
    if (config.level !== null) window.__LV = config.level;
    function reseedRandom() {
        if (config.seed === null) return;
        var state = config.seed >>> 0;
        Math.random = function () {
            state = (state + 0x6D2B79F5) | 0;
            var mixed = Math.imul(state ^ (state >>> 15), 1 | state);
            mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
            return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
        };
    }
    function send(message) { window.__runnerReport(JSON.stringify(message)); }
    function finish(result) { send({ type: 'result', json: JSON.stringify(result === undefined ? null : result) }); }
    function fail(error) { finish({ error: String((error && error.stack) || error) }); }
    function start() {
        if (!(window.__game && window.__game.state)) { setTimeout(start, 10); return; }
        send({ type: 'ready' });
        if (config.testSource === null) return;
        // script element = global scope, sau mọi script của game (giống harness cũ)
        var testScript = document.createElement('script');
        testScript.textContent = config.testSource;
        document.body.appendChild(testScript);
        reseedRandom();
        try {
            if (typeof window.__runTest !== 'function') { finish(null); return; }
            if (!window.__KEEP_TUT && typeof window.__game.skipTut === 'function') window.__game.skipTut();
            var result = window.__runTest();
            if (result && typeof result.then === 'function') result.then(finish).catch(fail);
            else finish(result);
        } catch (error) { fail(error); }
    }
    reseedRandom();
    window.addEventListener('load', function () { setTimeout(start, 0); });
}

// Chỉ đụng cây process Chrome đã spawn + profile đã tạo.
function killChromeTree(chromeProcess) {
    if (!chromeProcess.pid || chromeProcess.exitCode !== null || chromeProcess.signalCode !== null) return;
    spawnSync('taskkill', ['/PID', String(chromeProcess.pid), '/T', '/F'], { stdio: 'ignore' });
}
function removeProfileWarning(profileDir, error) { console.error(`Không xoá được profile tạm: ${profileDir} (${error.code})`); }
// Đường bình thường: đóng êm (Browser.close), quá 3s mới kill; xoá profile async (file còn bị khoá thì retry, không chặn các test khác).
async function closeChromeSession(session) {
    const { chromeProcess, profileDir, requestClose } = session;
    const hasExited = () => chromeProcess.exitCode !== null || chromeProcess.signalCode !== null;
    if (requestClose && !hasExited()) {
        requestClose();
        await new Promise(resolve => {      // clearTimeout: timer còn treo sẽ giữ node sống thêm 3s
            const giveUpTimer = setTimeout(resolve, 3000);
            chromeProcess.once('exit', () => { clearTimeout(giveUpTimer); resolve(); });
        });
    }
    killChromeTree(chromeProcess);
    chromeProcess.unref();                  // Chrome kẹt khi teardown (zombie) không được giữ node lại
    for (let attempt = 1; ; attempt++) {
        try { await fs.promises.rm(profileDir, { recursive: true, force: true }); break; }
        catch (error) {
            if (attempt >= 60) { removeProfileWarning(profileDir, error); break; }
            await sleep(500);
        }
    }
    activeChromeSessions.delete(session);
}
// Đường thoát gấp (exit/SIGINT): phải sync.
function destroyChromeSession(session) {
    killChromeTree(session.chromeProcess);
    try { fs.rmSync(session.profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
    catch (error) { removeProfileWarning(session.profileDir, error); }
}
process.on('exit', () => activeChromeSessions.forEach(destroyChromeSession));
['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'].forEach(signal => process.on(signal, () => process.exit(130)));

// 1 Chrome + 1 lần load trang. Không throw: trả {ready, resultJson, screenshotSaved, timedOut, failure, pageErrors}.
async function runPage({ htmlPath, screenshotPath, waitMs, testPath, extraChromeArgs }) {
    const outcome = { ready: false, resultJson: null, screenshotSaved: false, timedOut: false, failure: null, pageErrors: [] };
    const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-run-'));
    const graphicsArgs = process.env.SW === '1' ? ['--disable-gpu', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11'];
    const chromeProcess = spawn(CHROME_PATH, ['--headless=new', ...graphicsArgs, '--allow-file-access-from-files', '--hide-scrollbars',
        '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--mute-audio',
        `--window-size=${VIEWPORT_WIDTH},${VIEWPORT_HEIGHT}`, '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
        ...extraChromeArgs, 'about:blank'], { stdio: 'ignore' });
    const session = { chromeProcess, profileDir };
    activeChromeSessions.add(session);

    let abort;                                  // reject `aborted` -> mọi bước đang chờ bị cắt
    const aborted = new Promise((_, reject) => { abort = reject; });
    aborted.catch(() => {});
    const unlessAborted = promise => Promise.race([promise, aborted]);
    const timeoutTimer = setTimeout(() => { outcome.timedOut = true; abort(new Error(`TIMEOUT ${TIMEOUT_SECONDS}s`)); }, TIMEOUT_SECONDS * 1000);
    chromeProcess.on('error', error => abort(error));
    chromeProcess.on('exit', code => abort(new Error(`Chrome thoát sớm (code ${code})`)));

    try {
        // step 1: đọc port Chrome tự chọn, nối vào tab about:blank
        const portFile = path.join(profileDir, 'DevToolsActivePort');
        let debuggingPort = 0;
        while (!debuggingPort) {
            await unlessAborted(sleep(50));
            if (fs.existsSync(portFile)) debuggingPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
        }
        const targets = await unlessAborted(fetch(`http://127.0.0.1:${debuggingPort}/json/list`).then(response => response.json()));
        const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
        await unlessAborted(new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('Không nối được CDP')); }));

        let lastCommandId = 0;
        const pendingCommands = new Map();
        const send = (method, params = {}) => unlessAborted(new Promise((resolve, reject) => {
            pendingCommands.set(++lastCommandId, { resolve, reject });
            socket.send(JSON.stringify({ id: lastCommandId, method, params }));
        }));
        let markReady, markResult;
        const pageReady = new Promise(resolve => { markReady = resolve; });
        const testResult = new Promise(resolve => { markResult = resolve; });
        session.requestClose = () => { if (!outcome.timedOut && socket.readyState === 1) socket.send(JSON.stringify({ id: ++lastCommandId, method: 'Browser.close' })); };
        socket.onclose = () => abort(new Error('Mất kết nối CDP'));
        socket.onmessage = event => {
            const { id, method, params, result, error } = JSON.parse(event.data);
            if (id) {
                const pending = pendingCommands.get(id);
                if (!pending) return;
                pendingCommands.delete(id);
                if (error) pending.reject(new Error(error.message)); else pending.resolve(result);
            } else if (method === 'Runtime.bindingCalled') {
                const message = JSON.parse(params.payload);
                if (message.type === 'ready') { outcome.ready = true; markReady(); } else markResult(message.json);
            } else if (method === 'Runtime.exceptionThrown') {
                const details = params.exceptionDetails;
                outcome.pageErrors.push(details.exception?.description || details.text);
            } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
                outcome.pageErrors.push('console.error: ' + params.args.map(arg => arg.value ?? arg.description).join(' '));
            } else if (method === 'Page.javascriptDialogOpening') {
                send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
            } else if (method === 'Inspector.targetCrashed') abort(new Error('Tab bị crash'));
        };

        // step 2: inject bootstrap, load trang
        const seedText = process.env.SEED || '1';
        const config = {
            level: process.env.LV ? parseInt(process.env.LV, 10) : null,
            seed: testPath && seedText !== 'off' ? Number(seedText) : null,
            testSource: testPath ? fs.readFileSync(testPath, 'utf8').replace(/^\uFEFF/, '') : null,
        };
        await send('Runtime.enable');
        await send('Page.enable');
        await send('Runtime.addBinding', { name: '__runnerReport' });
        await send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT, deviceScaleFactor: 1, mobile: false });
        await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${pageBootstrap})(${JSON.stringify(config)});` });
        await send('Page.navigate', { url: pathToFileURL(htmlPath).href });

        // step 3: chờ ready (+ kết quả test) rồi chụp
        await unlessAborted(pageReady);
        if (testPath) outcome.resultJson = await unlessAborted(testResult);
        await unlessAborted(sleep(testPath ? SCREENSHOT_DELAY_AFTER_TEST_MS : waitMs));
        const { data: pngBase64 } = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(screenshotPath, Buffer.from(pngBase64, 'base64'));
        outcome.screenshotSaved = true;
    } catch (error) {
        outcome.failure = !outcome.ready && outcome.timedOut ? `game không ready sau ${TIMEOUT_SECONDS}s (window.__game.state)` : error.message;
    } finally {
        clearTimeout(timeoutTimer);
        closeChromeSession(session);          // không await: kết quả in ngay, node chỉ thoát khi dọn xong
    }
    // test không trả gì (không định nghĩa __runTest, lỗi cú pháp...) -> error kèm lỗi trang đầu tiên
    if (testPath && (outcome.resultJson === null || outcome.resultJson === 'null')) {
        outcome.resultJson = JSON.stringify({ error: outcome.failure || outcome.pageErrors[0] || 'test không trả kết quả' });
    }
    return outcome;
}

function printPageErrors(label, pageErrors) {
    pageErrors.slice(0, 5).forEach(message => console.error(`[page error]${label} ${String(message).slice(0, 300)}`));
    if (pageErrors.length > 5) console.error(`[page error]${label} ... còn ${pageErrors.length - 5} lỗi`);
}

async function runSingle([htmlArg, screenshotArg, waitArg, testArg, ...extraChromeArgs]) {
    if (!htmlArg || !screenshotArg) throw new Error('Dùng: node tools/run.js <html> <out.png> <waitMs> [test.js] [extra...]');
    const htmlPath = toAbsolutePath(htmlArg);
    const testPath = testArg ? toAbsolutePath(testArg) : null;
    if (!fs.existsSync(htmlPath)) throw new Error(`Không thấy file HTML: ${htmlArg}`);
    if (testPath && !fs.existsSync(testPath)) throw new Error(`Không thấy file test: ${testArg}`);
    const screenshotPath = toAbsolutePath(screenshotArg);
    const outcome = await runPage({ htmlPath, screenshotPath, testPath, waitMs: Number(waitArg || 2600), extraChromeArgs: extraChromeArgs.filter(Boolean) });
    console.log(`ready=${outcome.ready}`);
    if (outcome.screenshotSaved) console.log(`shot=${screenshotArg}`); else console.error('shot=MISSING');
    if (testPath) console.log(`CODE_RESULT: ${outcome.resultJson}`);
    printPageErrors('', outcome.pageErrors);
    if (outcome.failure) { console.error(`Lỗi: ${outcome.failure}`); process.exitCode = 1; }
}

function judge(testName, outcome, result) {
    if (outcome.timedOut) return 'TIMEOUT';
    if (outcome.failure) return 'ERROR';
    const verdict = typeof result?.pass === 'boolean' ? result.pass : testName === 'win' ? result?.won : undefined;
    if (typeof verdict === 'boolean') return verdict ? 'PASS' : 'FAIL';
    return result?.error ? 'ERROR' : 'DONE';
}

async function runSuite(suiteArgs) {
    const options = { jobs: '4', tests: __dirname };
    let htmlArg;
    for (let i = 0; i < suiteArgs.length; i++) {
        const flag = /^--(only|out|jobs|tests)$/.exec(suiteArgs[i]);
        if (flag) options[flag[1]] = suiteArgs[++i];
        else htmlArg = suiteArgs[i];
    }
    if (!htmlArg || !fs.existsSync(toAbsolutePath(htmlArg))) throw new Error(`Không thấy file HTML: ${htmlArg}`);
    const testsDir = toAbsolutePath(options.tests);
    let testNames = fs.readdirSync(testsDir).filter(file => /^test_.*\.js$/.test(file)).map(file => file.slice(5, -3));
    if (options.only) {
        const wantedNames = options.only.split(',');
        const unknownNames = wantedNames.filter(name => !testNames.includes(name));
        if (unknownNames.length) throw new Error(`Không có test: ${unknownNames.join(',')}`);
        testNames = wantedNames;
    }
    if (!testNames.length) throw new Error(`Không có test_*.js trong ${testsDir}`);
    const outputDir = options.out ? toAbsolutePath(options.out) : fs.mkdtempSync(path.join(os.tmpdir(), 'demo-suite-'));
    fs.mkdirSync(outputDir, { recursive: true });
    console.log(`out=${outputDir}  tests=${testNames.length}  jobs=${options.jobs}  seed=${process.env.SEED || '1'}`);

    const statusCounts = {};
    const queue = [...testNames];
    const suiteStart = Date.now();
    async function worker() {
        for (let testName; (testName = queue.shift()) !== undefined;) {
            const testStart = Date.now();
            const outcome = await runPage({
                htmlPath: toAbsolutePath(htmlArg), screenshotPath: path.join(outputDir, `${testName}.png`),
                testPath: path.join(testsDir, `test_${testName}.js`), waitMs: 0, extraChromeArgs: [],
            });
            const result = JSON.parse(outcome.resultJson);
            const status = judge(testName, outcome, result);
            const seconds = Number(((Date.now() - testStart) / 1000).toFixed(1));
            statusCounts[status] = (statusCounts[status] || 0) + 1;
            fs.writeFileSync(path.join(outputDir, `${testName}.json`),
                JSON.stringify({ name: testName, status, seconds, ready: outcome.ready, failure: outcome.failure, pageErrors: outcome.pageErrors, result }, null, 2));
            console.log(`${testName.padEnd(16)} ${String(seconds).padStart(6)}s  ${status.padEnd(7)} ${outcome.resultJson.slice(0, 200)}`);
            printPageErrors(` ${testName}:`, outcome.pageErrors);
        }
    }
    await Promise.all(Array.from({ length: Math.max(1, Number(options.jobs) || 4) }, worker));
    const summary = Object.entries(statusCounts).map(([status, count]) => `${status}=${count}`).join(' ');
    console.log(`TỔNG ${testNames.length} test, ${((Date.now() - suiteStart) / 1000).toFixed(1)}s: ${summary}`);
    if (statusCounts.FAIL || statusCounts.ERROR || statusCounts.TIMEOUT) process.exitCode = 1;
}

const commandArgs = process.argv.slice(2);
(commandArgs[0] === '--suite' ? runSuite(commandArgs.slice(1)) : runSingle(commandArgs))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
