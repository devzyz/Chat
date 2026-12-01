'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const profiles = require('./profiles.json');
const { validate } = require('./metrics');
const { historyScenarios, verifyDataset } = require('./largeHistory');
const { rates, verifyWindow } = require('./comprehensive');
const scenarios = ['login', 'same-server', 'cross-server', 'group', 'resources', 'mixed', 'offline'];

/** 把动态文本编码为 XML 属性或正文。 */
function escapeXml(value) { return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'); }
/** 格式化毫秒指标，缺失值明确展示为未获得。 */
function number(value) { return Number.isFinite(value) ? value.toFixed(2) : '未获得'; }
/** 核对本版拓扑每次采样的服务、独立进程身份和 Linux 资源计数。 */
function verifyProcessSamples(samples) {
    assert.ok(samples?.length > 0, 'missing-process-samples');
    const services = new Set(['ChatA', 'ChatB', 'GateServer', 'ResourceServer', 'VarifyServer']);
    for (const sample of samples) {
        const names = new Set(), pids = new Set();
        assert.equal(sample.processes.length, services.size);
        for (const { name, pid, cpuTicks, rssKiB } of sample.processes) {
            names.add(name);
            pids.add(pid);
            assert.ok(Number.isSafeInteger(pid) && pid > 0);
            assert.ok(Number.isSafeInteger(cpuTicks) && cpuTicks >= 0);
            assert.ok(Number.isSafeInteger(rssKiB) && rssKiB > 0);
        }
        assert.deepEqual(names, services);
        assert.equal(pids.size, services.size);
    }
}
/** 验证完整执行矩阵、源码身份和清理结果，保留旧版下载报告的验证合同。 */
function verify(report, sha) {
    assert.match(sha, /^[a-f0-9]{40}$/); assert.equal(report.sha, sha);
    assert.ok(Object.hasOwn(profiles, report.profile));
    assert.equal(report.status, 'passed'); assert.equal(report.cleanup?.complete, true);
    assert.equal(report.failures.length, 0);
    assert.ok([1, 2].includes(report.schemaVersion), 'unknown-performance-report-version');
    if (report.schemaVersion === 2) verifyProcessSamples(report.samples);
    const profile = profiles[report.profile];
    if (profile.dataset) {
        assert.equal(report.schemaVersion, 2);
        assert.deepEqual(report.parameters, profile);
        verifyDataset(report.dataset, profile.dataset);
    }
    const comprehensive = report.profile === 'comprehensive';
    const selected = comprehensive ? Object.keys(rates(profile)) : profile.dataset ? historyScenarios : scenarios;
    const expected = Array.from({ length: profile.repeats },
        // 为每轮展开唯一场景集合。
        (_, index) => selected.map(
            // 生成场景结果键。
            name => `${index + 1}:${name}`)).flat().sort();
    // 提取实际场景结果键。
    assert.deepEqual(report.results.map(row => `${row.round}:${row.name}`).sort(), expected);
    // 检查独立预热证据完整性。
    assert.deepEqual(report.warmups.map(row => `${row.round}:${row.name}`).sort(), expected);
    for (const row of report.warmups) {
        validate(row.result.metrics || row.result);
        if (comprehensive) verifyWindow(profile, row.name, row.result, profile.warmupSeconds, report.videoBytes);
        else if (profile.dataset) assert.equal(row.result.planned, profile.rate * profile.warmupSeconds);
        if (row.name === 'mixed') validate(row.result.resources);
    }
    for (const row of report.results) {
        validate(row.metrics);
        if (comprehensive) verifyWindow(profile, row.name, row, profile.seconds, report.videoBytes);
        else if (profile.dataset) {
            assert.equal(row.metrics.planned, profile.rate * profile.seconds, 'large-history-planned');
            if (row.name === 'history-cross-write') {
                assert.equal(row.metrics.ackMs?.count, row.metrics.planned, 'missing-acks');
                assert.equal(row.metrics.deliveryMs?.count, row.metrics.planned, 'missing-deliveries');
            }
        }
        if (row.name === 'mixed') { assert.ok(row.resources, 'missing-mixed-resource-evidence'); validate(row.resources); }
    }
}
/** 写入机器报告、JUnit 和简明中文报告；失败与未执行状态均保留。 */
function write(root, report) {
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'metrics.json'), JSON.stringify(report, null, 2));
    // 将每个场景指标呈现为简洁表格。
    const rows = report.results.map(row => {
        const m = row.metrics;
        return `| ${row.round} / ${row.name} | ${m.completed}/${m.planned} | ${number(m.throughput)} | ${number(m.latencyMs.p95)} | ${number(m.latencyMs.p99)} | ${number(m.deliveryMs?.p95)} | ${m.pass ? '通过' : '失败'} |`;
    });
    // 筛选含资源吞吐的场景。
    const resourceRows = report.results.filter(row => row.metrics.bytes !== undefined || row.resources)
        // 呈现资源吞吐并保留混合场景独立结果。
        .map(row => {
            const value = row.resources || row.metrics;
            return `- 第 ${row.round} 轮 ${row.name}：${number(value.mibPerSecond)} MiB/s，${value.completed}/${value.planned} 次，${value.pass ? '通过' : '失败'}。`;
        });
    const markdown = `# 性能测试报告\n\n状态：${report.status}；档位：${report.profile}。\n\n` +
        `提交：\`${report.sha}\`。运行：[GitHub Actions](${report.url})。\n\n` +
        `数据库镜像：\`${report.environment?.databaseImage || '未记录'}\`。\n\n` +
        `环境：GitHub Ubuntu 24.04，同机正式服务与临时依赖；${report.environment?.cpus || '?'} vCPU，` +
        `${number((report.environment?.memoryBytes || 0) / 1073741824)} GiB RAM，Node ${report.environment?.node || '?' }。\n\n` +
        (report.dataset ? `预装消息 ${report.dataset.totalRows} 条。各私聊实际行数 ${report.dataset.rowsPerChat.join('、')}。\n\n` : '') +
        '| 轮次 / 场景 | 完成/计划 | 业务完成/秒 | p95 ms | p99 ms | 接收 p95 ms | 结果 |\n' +
        '|---|---:|---:|---:|---:|---:|---|\n' + rows.join('\n') + '\n\n' +
        resourceRows.join('\n') + '\n\n' +
        `清理：${report.cleanup?.complete ? '通过' : '未完成'}。失败分类：${report.failures
            // 对外报告只列每次失败的阶段和分类。
            .map(item => `${item.stage}: ${item.category}`).join('；') || '无'}。\n\n` +
        'JSON 工件包含提交确认/接收百分位、未发送数量、事件循环延迟、资源字节吞吐、各进程 CPU/RSS 与各阶段计时。\n\n' +
        '此结果为 Linux 共享运行器同机基线，不代表公网体验、Windows 性能或生产容量。群聊包含两秒补拉等待。' +
        '速度指标暂不作为回归门禁；业务错误、超时、缺样本、消息或内容错误、清理失败会失败。\n\n' +
        `调用示例：\`$chat-performance 对目标分支运行 ${report.profile} 并下载报告\`。\n`;
    fs.writeFileSync(path.join(root, '测试.md'), markdown);
    // 生成场景业务正确性用例。
    const cases = report.results.map(row =>
        `<testcase name="${row.round}-${escapeXml(row.name)}">${row.metrics.pass && (!row.resources || row.resources.pass) ? '' : '<failure message="scenario-failed"/>'}</testcase>`);
    for (const failure of report.failures) cases.push(`<testcase name="${escapeXml(failure.stage)}"><failure message="${escapeXml(failure.category)}"/></testcase>`);
    if (report.status !== 'passed' && !report.failures.length) cases.push('<testcase name="completion"><failure message="incomplete"/></testcase>');
    fs.writeFileSync(path.join(root, 'performance.xml'), `<testsuite name="performance" tests="${cases.length}">${cases.join('')}</testsuite>\n`);
    return markdown;
}
if (require.main === module) {
    const [root, sha] = process.argv.slice(2);
    verify(JSON.parse(fs.readFileSync(path.join(root, 'metrics.json'))), sha);
}
module.exports = { scenarios, verify, write };
