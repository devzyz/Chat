'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { reportGroups, writeReports } = require('./serviceReports');
const { reserve } = require('./fourProcessCases');

// 模拟监督器停止竞态：提前信号会将原本正常退出改成 143，必须先等待协议退出。
test('Qt protocol shutdown waits for natural exit before signalling its supervisor', async () => {
    const { stop } = require('./fourProcessCases');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-qt-stop-'));
    const report = path.join(root, 'report.json');
    let settle;
    let signalled = false;
    // 保存模拟监督器退出事件。
    const exited = new Promise(resolve => { settle = resolve; });
    // 模拟监督器只在结束时写入实际退出码报告。
    const complete = exitCode => {
        fs.writeFileSync(report, JSON.stringify({ complete: true, escalated: false, exitCode })); settle(0);
    };
    // Qt 异步清理完成后正常退出，无需监督器发信号。
    const timer = setTimeout(() => complete(0), 30);
    const owned = { name: 'released', report, exited, child: {
        /** 在正常退出前收到监督器信号会打断 Qt 清理，明确暴露竞态。 */
        kill() { signalled = true; clearTimeout(timer); complete(143); }
    } };
    try {
        await stop(owned, 0, { graceful: true });
        assert.equal(signalled, false);
        assert.equal(owned.stopped, true);
    } finally { clearTimeout(timer); fs.rmSync(root, { recursive: true }); }
});

// 验证四进程报告要求完整用例集，缺失或失败记录不能生成成功证据。
test('four-process reports cannot be replaced by passed adapter cases', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-four-report-'));
    try {
        const groups = reportGroups('3C-07');
        // 定位四进程报告组。
        assert.equal(groups.find(value => value.prefix === 'T10-4PROC-').expected, 18);
        const cases = groups.filter(
            // 选取其他依赖报告组作为完整性对照。
            value => value.prefix !== 'T10-4PROC-').flatMap(
            // 为单个报告组建立完整的合成通过记录。
            group =>
            // 生成连续编号的单条合成 Test ID。
            Array.from({ length: group.expected }, (_, index) => ({ id: group.prefix + String(index + 1).padStart(2, '0'), pass: true })));
        writeReports(root, '3C-07', cases);
        assert.match(fs.readFileSync(path.join(root, 'linux_four_process.xml'), 'utf8'), /<failure/);
        for (let index = 1; index <= 18; index++) cases.push({ id: `T10-4PROC-${String(index).padStart(2, '0')}`, pass: index !== 18 });
        writeReports(root, '3C-07', cases);
        assert.match(fs.readFileSync(path.join(root, 'linux_four_process.xml'), 'utf8'), /failures="1"/);
    } finally { fs.rmSync(root, { recursive: true }); }
});

// 验证协议退出卡住时有界发信号清理，清理成功不能掩盖自然退出失败。
test('Qt graceful timeout still stops ownership but never passes', async () => {
    const { stop } = require('./fourProcessCases');
    const { caseDiagnostic } = require('./dependencyCoordinator');
    let settle;
    let signalled = false;
    const owned = {
        name: 'released',
        // 等待清理信号触发监督器退出。
        exited: new Promise(resolve => { settle = resolve; }),
        child: {
            // 记录清理信号并终止等待中的监督器。
            kill() {
                signalled = true;
                settle(0);
            }
        }
    };
    const started = performance.now();
    // 验证只保留固定客户端名和超时分类。
    await assert.rejects(stop(owned, 0, { graceful: true }), error => {
        assert.deepEqual(caseDiagnostic(error), { stage: 'stop-released', category: 'graceful-timeout' });
        return true;
    });
    assert.equal(signalled, true);
    assert.notEqual(owned.stopped, true);
    assert.ok(performance.now() - started < 15000);
});

// 验证同时持有的两个临时端口不同，并分别释放。
test('application port leases are unique until explicitly released', async () => {
    const first = await reserve();
    const second = await reserve();
    try { assert.notEqual(first.port, second.port); }
    finally { await first.release(); await second.release(); }
});


// 验证非零进程退出保存白名单诊断，并传播到四进程报告。
test('process shutdown reports retain safe failure identity and reject incomplete cleanup', async () => {
    const { stop } = require('./fourProcessCases');
    const { caseDiagnostic } = require('./dependencyCoordinator');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-stop-report-'));
    try {
        const report = path.join(root, 'report.json');
        const owned =
            // 建立已退出的所属进程替身，供停止报告校验。
            () => ({ name: 'ChatServer', report, child: {
            // 替身进程已退出，无需实际发送终止信号。
            kill() {} }, exited: Promise.resolve(0) });
        fs.writeFileSync(report, JSON.stringify({ complete: true, escalated: false, exitCode: 139 }));
        // 核对停止失败保留正式服务名称与真实退出分类。
        await assert.rejects(stop(owned()), error => {
            assert.deepEqual(caseDiagnostic(error), { stage: 'stop-ChatServer', category: 'exit-139' });
            return true;
        });
        fs.writeFileSync(report, JSON.stringify({ complete: false, escalated: true, exitCode: 137 }));
        await assert.rejects(stop(owned()), /stop-escalated/);
        fs.writeFileSync(report, JSON.stringify({ complete: true, escalated: false, exitCode: 0 }));
        const successful = owned();
        await stop(successful);
        assert.equal(successful.stopped, true);
        await stop(successful);
        assert.equal(caseDiagnostic(new Error('FourProcess:ChatServer:secret-token')), undefined);
        assert.equal(caseDiagnostic(new Error('FourProcess:private-account:exit-1')), undefined);
        assert.deepEqual(caseDiagnostic(new Error('FourProcess:released:exit-143')),
            { stage: 'stop-released', category: 'exit-143' });
        assert.equal(caseDiagnostic(new Error('FourProcess:released:secret-token')), undefined);
        const cases = [
            { id: 'T10-4PROC-10', name: 'occupied port', pass: false,
              diagnostic: caseDiagnostic(new Error('FourProcess:GateServer:harness-incomplete')) },
            { id: 'T10-4PROC-06', name: 'authentication', pass: false,
              diagnostic: { stage: 'auth-login', category: 'assertion' } },
            { id: 'T10-4PROC-18', name: 'cleanup', pass: false,
              diagnostic: { stage: 'private-account', category: 'secret-token' } }
        ];
        writeReports(root, '3C-07', cases);
        const manifest = JSON.parse(fs.readFileSync(path.join(root, 'phase3c-reports.json'), 'utf8'));
        // 从清单中定位四进程报告结果。
        const recorded = manifest.reports.find(group => group.prefix === 'T10-4PROC-').cases;
        assert.deepEqual(recorded[0].diagnostic, { stage: 'stop-GateServer', category: 'harness-incomplete' });
        assert.deepEqual(recorded[1].diagnostic, { stage: 'auth-login', category: 'assertion' });
        assert.equal(recorded[2].diagnostic, undefined);
        assert.match(fs.readFileSync(path.join(root, 'linux_four_process.xml'), 'utf8'), /stop-GateServer:harness-incomplete/);
        assert.doesNotMatch(JSON.stringify(manifest), /private-account|secret-token/);
    } finally { fs.rmSync(root, { recursive: true }); }
});


// 使用真实 gRPC 验证 C++ 省略零值的成功回复，不把业务拒绝归零。
test('four-process RPC preserves omitted proto3 success and explicit rejection codes', { timeout: 10000 }, async () => {
    const { createRequire } = require('node:module');
    const requireVarify = createRequire(path.resolve(__dirname, '../../VarifyServer/package.json'));
    const grpc = requireVarify('@grpc/grpc-js');
    const loader = requireVarify('@grpc/proto-loader');
    const definition = grpc.loadPackageDefinition(loader.loadSync(path.resolve(__dirname, '../../proto/varify.proto')));
    const { rpcRequest } = require('./fourProcessCases');
    const server = new grpc.Server();
    server.addService(definition.message.VarifyService.service, {
        /** 省略 error 字段模拟 C++ proto3 零值编码，其他分支保留明确业务错误。 */
        getVarifyCode(call, callback) {
            if (call.request.email === 'one') callback(null, {});
            else if (call.request.email === 'two') callback(null, { error: 1011 });
            else callback({ code: grpc.status.UNAVAILABLE, message: 'fixture unavailable' });
        }
    });
    try {
        // 绑定本用例拥有的动态 loopback 端口。
        const port = await new Promise((resolve, reject) => {
            server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(),
                // 将真实绑定结果返回测试。
                (error, bound) => error ? reject(error) : resolve(bound));
        });
        assert.equal((await rpcRequest(port, 'VarifyService', 'GetVarifyCode', { email:
            'one' })).error, 0);
        assert.equal((await rpcRequest(port, 'VarifyService', 'GetVarifyCode', { email:
            'two' })).error, 1011);
        await assert.rejects(rpcRequest(port, 'VarifyService', 'GetVarifyCode', { email:
            'three' }),
            // 传输失败不能被解释成零值成功。
            error => error.code === grpc.status.UNAVAILABLE);
    } finally { server.forceShutdown(); }
});
