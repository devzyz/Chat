'use strict';
const assert = require('node:assert/strict');
const { performance, monitorEventLoopDelay } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');

/** 计算最近秩百分位，空样本保持 null，不伪报零延迟。 */
function distribution(samples) {
    if (!samples.length) return { count: 0, p50: null, p95: null, p99: null, max: null };
    // 只接收有限非负观测值。
    assert.ok(samples.every(value => Number.isFinite(value) && value >= 0));
    // 按数值升序排列观测。
    const sorted = [...samples].sort((a, b) => a - b);
    // 读取最近秩百分位。
    const percentile = p => sorted[Math.ceil(sorted.length * p) - 1];
    return { count: sorted.length, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max: sorted.at(-1) };
}

/** 使用固定计划时刻投递负载；超出积压上限时记录未发送，不补发突发流量。 */
async function measure({ seconds, rate, maxPending, action, signal, plannedCount }) {
    const start = performance.now();
    const pending = new Set();
    const latency = [], lag = [], errors = {}, errorDetails = [];
    let sent = 0, completed = 0, unsent = 0;
    const loop = monitorEventLoopDelay({ resolution: 20 }); loop.enable();
    const total = plannedCount ?? Math.ceil(seconds * rate);
    assert.ok(Number.isSafeInteger(total) && total > 0);
    for (let index = 0; index < total; index++) {
        if (signal?.aborted) break;
        const due = start + index * 1000 / rate;
        const wait = due - performance.now();
        if (wait > 0) await delay(wait);
        if (signal?.aborted) break;
        const late = Math.max(0, performance.now() - due); lag.push(late);
        if (pending.size >= maxPending || late > Math.max(100, 1000 / rate)) { unsent++; continue; }
        sent++;
        const begin = performance.now();
        // 启动一个真实业务动作。
        const operation = Promise.resolve().then(() => action(index))
            // 保存成功完成的业务延迟。
            .then(() => {
                completed++;
                latency.push(performance.now() - begin);
            })
            // 聚合固定错误分类，避免记录凭据及报文。
            .catch(error => {
                const firstLine = error.message.split('\n')[0];
                const category = /^[a-z][a-z0-9-]{0,70}$/.test(firstLine) ? firstLine : 'assertion-or-operation';
                errors[category] = (errors[category] || 0) + 1;
                if (errorDetails.length < 20) errorDetails.push({ operationIndex: index, category,
                    // 只保留调用位置，不记录业务数据。
                    location: error.stack?.split('\n').find(line => /^\s+at /.test(line))?.trim(),
                    actualNumber: typeof error.actual === 'number' ? error.actual : undefined,
                    expectedNumber: typeof error.expected === 'number' ? error.expected : undefined });
            })
            // 成功和失败的动作都要归还在途名额。
            .finally(() => pending.delete(operation));
        pending.add(operation);
    }
    await Promise.all(pending);
    const remainder = start + seconds * 1000 - performance.now();
    if (remainder > 0 && !signal?.aborted) await delay(remainder);
    const end = performance.now(); loop.disable();
    signal?.throwIfAborted();
    const elapsedSeconds = Math.max(seconds, (end - start) / 1000);
    return { planned: total, sent, completed, unsent, errors, errorDetails, seconds, elapsedSeconds,
        throughput: completed / elapsedSeconds, latencyMs: distribution(latency), schedulingLagMs: distribution(lag),
        eventLoopMs: { p95: loop.percentile(95) / 1e6, max: loop.max / 1e6 },
        pass: completed === total && Object.keys(errors).length === 0 && unsent === 0 };
}

/** 校验完整单次场景证据，缺样本或任一业务失败均不可通过。 */
function validate(result) {
    assert.equal(result.pass, true, 'scenario-failed');
    assert.ok(result.completed > 0 && result.latencyMs.count === result.completed, 'missing-samples');
    assert.equal(result.completed, result.planned);
    assert.equal(result.unsent, 0);
    assert.equal(Object.keys(result.errors).length, 0);
}
module.exports = { distribution, measure, validate };
