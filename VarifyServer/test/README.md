# VarifyServer tests

The directories follow production contracts. Domain and Level are independent
metadata; reports are split by Level.

| Directory | Domain | Level | Coverage |
| --- | --- | --- | --- |
| [protocol](protocol/README.md) | Foundation | Unit | Error constants and service descriptors loaded from the canonical proto. |
| [handler](handler/README.md) | Business | Unit | Injected Redis/SMTP/UUID/logger behavior and log redaction. |
| [startup](startup/README.md) | Architecture | Unit / Integration | Bind/start transitions through a fake server and direct-process bind failure on an occupied loopback port. |
| [config](config/README.md) | Foundation | Integration | Configuration loading in isolated child processes. |
| [rpc](rpc/README.md) | Architecture | Integration | Real dynamic-loopback gRPC registration and routing. |
| [smtp](smtp/README.md) | Foundation | Unit / Integration | SMTP config/results/deadline and real loopback faults. Hosted Mailpit covers delivery. |
| [redis](redis/README.md) | Foundation | Unit / Integration | Lazy client, atomic TTL and bounded shutdown. Hosted Redis covers data and restart behavior. |
| [tls](tls/README.md) | Architecture | Integration | Real loopback TLS, certificate checks, backpressure and bind-failure cleanup. |

From `VarifyServer`, run `npm run test:unit`, `npm run test:integration`, or
`npm test`. The repository entry point is `RunVarifyTests`. CI writes
`build/test-results/varify_unit.xml` and `varify_integration.xml`; a missing
report is an error. Normal tests use no external Redis or public SMTP; the SMTP
Integration suite opens only its own dynamic loopback fault peers. Hosted
`varify_smtp.xml` and `varify_redis.xml` separately record the disposable adapter selectors.
The normal runner registry owns the report counts.

本轮 handler 回归覆盖同邮箱 12 个并发请求只生成/发送一次、冷却复用与消费后重发；
Redis 单元及真实服务合同覆盖 `SET EX NX` 不覆盖已有验证码。默认监听收敛到 loopback。

`handler` also checks independent registration/reset keys, cooling and consumption namespaces,
and invalid purpose inputs. TLS certificates are generated in a test-owned temporary directory.
