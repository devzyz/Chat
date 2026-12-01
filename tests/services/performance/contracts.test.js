'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { encode, Decoder, Client, post } = require('./client');
const { distribution, measure, validate } = require('./metrics');
const { verify, scenarios } = require('./report');
const { selectPolicy } = require('../../../scripts/ci/ciPolicy');

// 验证短连接、业务错误和总期限。
test('Gate HTTP uses independent connections and preserves errors without retry', async () => {
    let requests = 0; const ports = new Set();
    // 提供受控 Gate 响应。
    const server = http.createServer((request, response) => {
        requests++; ports.add(request.socket.remotePort); assert.equal(request.headers.connection, 'close');
        if (request.url === '/timeout') return;
        response.end(JSON.stringify({ error: request.url === '/error' ? 1001 : 0 }));
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}`;
    try {
        await post(url, {}); await post(url, {}); assert.equal(ports.size, 2);
        await assert.rejects(post(`${url}/error`, {}), /gate-1001/);
        await assert.rejects(post(`${url}/timeout`, {}, 30), /http-timeout/);
        assert.equal(requests, 4);
    } finally {
        server.closeAllConnections();
        // 等待本用例的监听器释放端口。
        await new Promise(resolve => server.close(resolve));
    }
});

// 使用真实编码字节验证增量解析。
test('frames preserve fragmentation and coalescing and reject malformed lengths', () => {
    const decoder = new Decoder(), frames = [];
    const input = Buffer.concat([encode(1006, { error: 0 }), encode(1021, { error: 0 })]);
    for (const byte of input)
        // 逐字节输入，只在解码器交付完整帧时记录结果。
        decoder.feed(Buffer.from([byte]), (id, value) => frames.push([id, value]));
    assert.deepEqual(frames, [[1006, { error: 0 }], [1021, { error: 0 }]]);
    const combined = [];
    // 一次送入两个完整帧，按回调顺序记录消息 ID。
    new Decoder().feed(input, id => combined.push(id));
    assert.deepEqual(combined, [1006, 1021]);
    // 零长度报文不能被接收。
    assert.throws(() => new Decoder().feed(Buffer.from([3, 238, 0, 0]),
        // 非法帧不得抵达此回调。
        () => {}));
    // 超限请求必须在写 socket 前拒绝。
    assert.throws(() => encode(1016, { body: 'x'.repeat(2048) }));
});

/** 创建本次 loopback 服务器，所有 socket 在测试结束时清理。 */
async function fixture(t, receive) {
    const sockets = new Set();
    // 在连接上使用相同生产帧合同。
    const server = net.createServer(socket => {
        sockets.add(socket); const decoder = new Decoder();
        // 把完整请求交给测试场景。
        socket.on('data', bytes => decoder.feed(bytes,
            // 登录由夹具确认，其他请求由用例驱动。
            (id, value) => {
                if (id === 1005) socket.write(encode(1006, { error: 0 })); else receive(socket, id, value);
            }));
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    // 清理本次监听和所有已接受连接。
    t.after(async () => {
        for (const socket of sockets) socket.destroy(); server.close(); await once(server, 'close');
    });
    const client = new Client(server.address().port, 1, 'fixture', 100);
    // 结束测试客户端心跳与等待者。
    t.after(() => client.close());
    return client.connect();
}

// 保留服务端提交错误类别并丢弃未知敏感正文。
test('message errors retain only allowlisted commit classifications', async t => {
    // 返回受控业务错误，不改变失败语义。
    const client = await fixture(t, (socket, id, value) => {
        socket.write(encode(id + 1, { error: 1011, commit_error: value.kind }));
    });
    await assert.rejects(client.request(1016, 1017, { kind: 'DeadlineExceeded' }), /^Error: business-1017-1011-deadline-exceeded$/);
    await assert.rejects(client.request(1016, 1017, { kind: 'StorageUnavailable' }), /^Error: business-1017-1011-storage-unavailable$/);
    await assert.rejects(client.request(1016, 1017, { kind: 'private payload' }), /^Error: business-1017-1011$/);
});

// 错序真实 socket 回包必须仍匹配正确请求。
test('correlation handles out-of-order responses and notifications', async t => {
    const received = [];
    // 收集两个请求并倒序返回。
    const client = await fixture(t, (socket, id, value) => {
        received.push(value);
        if (received.length === 2) {
            socket.write(encode(1018, { error: 0, notify_msgs: [] }));
            for (const item of [...received].reverse()) socket.write(encode(id + 1, { ...item, error: 0 }));
        }
    });
    const results = await Promise.all([client.correlated(1036, { index: 1 }), client.correlated(1036, { index: 2 })]);
    // 提取响应与原请求的关联。
    assert.deepEqual(results.map(value => value.index), [1, 2]);
});

// 验证失败路径不能被当作业务成功。
test('timeouts, business errors, disconnect and backpressure reject pending work', async t => {
    // 默认不回包以验证截止时间。
    const client = await fixture(t, () => {});
    await assert.rejects(client.request(1020, 1021, { uid: 1 }), /timeout/);
    const pending = client.request(1020, 1021, { uid: 1 }); client.close(); await assert.rejects(pending, /shutdown/);
    // 返回明确业务拒绝。
    const denied = await fixture(t, (socket, id) => socket.write(encode(id + 1, { error: 7 })));
    await assert.rejects(denied.request(1020, 1021, { uid: 1 }), /business/);
    // 填满有限在途请求。
    const requests = Array.from({ length: 64 }, () => denied.correlated(1036, {}));
    const completed = Promise.allSettled(requests);
    await assert.rejects(denied.correlated(1036, {}), /backpressure/); denied.close(); await completed;
});

// 核对统计边界和缺失样本拒绝。
test('percentiles and empty samples cannot manufacture a pass', () => {
    assert.equal(distribution([]).p95, null);
    assert.deepEqual(distribution([4, 1, 3, 2]), { count: 4, p50: 2, p95: 4, p99: 4, max: 4 });
    // 非数值样本不能参与统计。
    assert.throws(() => distribution([NaN]));
    // 空报告即便声称成功也应拒绝。
    assert.throws(() => validate({ pass: true, completed: 0 }));
});

// 通过有界慢操作验证压测端不会隐藏积压。
test('fixed rate accounts for successful, failed and unsent operations', async () => {
    const good = await measure({
        seconds: 0.03, rate: 100, maxPending: 3,
        // 立即完成，不占用后续请求的在途名额。
        action: async () => {}
    });
    validate(good); assert.equal(good.planned, 3);
    const slow = await measure({
        seconds: 0.1, rate: 100, maxPending: 1,
        // 在下一次发送到期时仍占用唯一的在途名额。
        action: () => delay(80)
    });
    assert.ok(slow.unsent > 0); assert.equal(slow.pass, false);
    const bad = await measure({
        seconds: 0.01, rate: 100, maxPending: 1,
        // 注入应由报告保留的业务失败类别。
        action: async () => { throw new Error('fixture-failure'); }
    });
    assert.equal(bad.errors['fixture-failure'], 1); assert.equal(bad.pass, false);
    const mismatch = await measure({ seconds: 0.01, rate: 100, maxPending: 1,
        // 模拟带敏感业务正文的断言，报告只保留安全类别和位置。
        action: async () => {
            assert.equal('private-content', 'other-content', 'offline-content');
        } });
    assert.equal(mismatch.errors['offline-content'], 1);
    assert.equal(mismatch.errorDetails[0].operationIndex, 0);
    assert.ok(!JSON.stringify(mismatch).includes('private-content'));
});

// 用完整夹具及受控损坏验证证据门禁。
test('report rejects missing scenes, duplicate scenes, wrong SHA and incomplete cleanup', () => {
    const sha = 'a'.repeat(40);
    const metric = { pass: true, completed: 1, planned: 1, unsent: 0, errors: {}, latencyMs: { count: 1 } };
    const report = { schemaVersion: 2, sha, status: 'passed', profile: 'smoke', cleanup: { complete: true }, failures: [],
        samples: [{ processes: ['GateServer', 'ChatA', 'ChatB', 'ResourceServer', 'VarifyServer'].map(
            // 为每个正式服务保留独立进程采样。
            (name, index) => ({ name, pid: index + 1, cpuTicks: 0, rssKiB: 128 })) }],
        // 为每个场景建立独立预热证据。
        warmups: scenarios.map(name => ({ round: 1, name,
            result: name === 'mixed' ? { metrics: metric, resources: metric } : metric })),
        // 创建完整唯一场景证据。
        results: scenarios.map(name => ({ round: 1, name, metrics: metric,
            ...(name === 'mixed' ? { resources: metric } : {}) })) };
    verify(report, sha);
    verify({ ...report, schemaVersion: 1, samples: [] }, sha);
    // 缺样本、缺实例及重复进程均不能通过。
    assert.throws(() => verify({ ...report, samples: [] }, sha));
    const processes = report.samples[0].processes;
    // 删除一个服务进程的采样应使报告无效。
    assert.throws(() => verify({ ...report, samples: [{ processes: processes.slice(1) }] }, sha));
    // 两个服务拥有相同的 PID 时拒绝采样。
    assert.throws(() => verify({ ...report, samples: [{ processes: [
        { ...processes[0], pid: processes[1].pid }, ...processes.slice(1)
    ] }] }, sha));
    // 源码身份不符拒绝。
    assert.throws(() => verify(report, 'b'.repeat(40)));
    // 缺场景拒绝。
    assert.throws(() => verify({ ...report, results: report.results.slice(1) }, sha));
    // 重复场景拒绝。
    assert.throws(() => verify({ ...report, results: [...report.results, report.results[0]] }, sha));
    // 清理缺失拒绝。
    assert.throws(() => verify({ ...report, cleanup: null }, sha));
    // 缺少预热证据拒绝。
    assert.throws(() => verify({ ...report, warmups: [] }, sha));
    // 混合场景资源证据缺失拒绝。
    assert.throws(() => verify({ ...report,
        // 注入混合场景子报告缺失。
        results: report.results.map(row => ({ ...row, resources: undefined })) }, sha));
});

// 验证性能选择与已有 CI 路由兼容。
test('performance is manually isolated from full, quick, maintenance and publication', () => {
    const event = { repository: { default_branch: 'develop' }, inputs: { mode: 'performance', performance_profile: 'smoke' } };
    assert.equal(selectPolicy('workflow_dispatch', 'refs/heads/feature', event).performance_profile, 'smoke');
    assert.equal(selectPolicy('push', 'refs/heads/develop', event).mode, 'quick');
    for (const flag of ['refresh_tools', 'cold_linux', 'real_acceptance']) {
        // 混用维护专项时不能静默退化。
        assert.throws(() => selectPolicy('workflow_dispatch', 'refs/heads/develop',
            { ...event, inputs: { ...event.inputs, [flag]: true } }));
    }
    // 未知负载档位必须失败。
    assert.throws(() => selectPolicy('workflow_dispatch', 'refs/heads/develop',
        { ...event, inputs: { mode: 'performance', performance_profile: 'unknown' } }));
});


// 取消后等待已有动作退出且停止后续投递。
test('cancellation drains in-flight work before returning and does not launch more', async () => {
    const controller = new AbortController(); let launched = 0, active = 0;
    const result = measure({ seconds: 0.1, rate: 100, maxPending: 1, signal: controller.signal,
        // 在动作内触发取消并模拟异步收敛。
        action: async () => {
            launched++; active++; controller.abort(new Error('cancelled')); await delay(10); active--;
        } });
    await assert.rejects(result, /cancelled/); assert.equal(launched, 1); assert.equal(active, 0);
});

// 有限账号集合不受浮点误差影响，预热样本不混入下一窗口。
test('explicit operation count and separate warmup cannot distort measurements', async () => {
    const warmup = await measure({ seconds: 0.01, rate: 500 / 60, plannedCount: 1, maxPending: 1,
        // 制造预热失败。
        action: async () => { throw new Error('warmup-failure'); } });
    assert.equal(warmup.pass, false);
    const measured = await measure({ seconds: 0.01, rate: 500 / 60, plannedCount: 1, maxPending: 1,
        // 正式窗口成功动作。
        action: async () => {} });
    assert.equal(measured.planned, 1); assert.equal(measured.completed, 1); assert.deepEqual(measured.errors, {});
});
