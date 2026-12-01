# Windows Server tests

`RunServerTests` builds the native servers and their registered Windows regression targets against the existing vcpkg installation.

| Module | Domain | Level | Target/report |
| --- | --- | --- | --- |
| [config](config/README.md), [messaging](messaging/README.md), [transport](transport/README.md), [protocol](protocol/README.md), [rpc](rpc/README.md) | Foundation | Unit | `server_unit_tests` / `server_unit.xml` |
| [message-receipt](message-receipt/README.md) | Business | Unit | `server_unit_tests` / `server_unit.xml` |
| [logic-dispatcher](logic-dispatcher/README.md) | Architecture | Unit | `server_unit_tests` / `server_unit.xml` |
| [gate-request](gate-request/README.md) (requests and routing) | Business/Architecture | Unit + Component | `server_unit_tests`, `server_component_tests` / `server_unit.xml`, `server_component.xml` |
| [chat-session-state](chat-session-state/README.md) | Architecture | Component + Integration | `server_component_tests`, `server_integration_tests` |
| [lifecycle](lifecycle/README.md) | Foundation | Unit | Chat/Gate Unit targets and reports |
| [data](data/README.md) | Foundation | Unit + Component | `server_unit_tests`, `server_component_tests` / `server_unit.xml`, `server_component.xml` |
| [gate-response](gate-response/README.md) | Architecture | Component | `server_component_tests` / `server_component.xml` |
| [startup](startup/README.md), protocol/RPC loopback | Architecture | Integration | `server_integration_tests`, `chat_grpc_client_tests` / `server_integration.xml`, `server_chat_grpc_integration.xml` |
| [integration-host](integration-host/README.md) | Architecture | Integration | `server_integration_tests` / `server_integration.xml` |
| [process-harness](process-harness/README.md) | Architecture | Integration | `server_integration_tests` / `server_integration.xml` |
| [resource](resource/README.md) | Business | Integration | `ResourceTests` / `server_resource_integration.xml`（存储合同）；HTTP/数据库等扩展使用专项入口 |

```powershell
.\scripts\windows-local.ps1 -Task RunServerTests -Configuration Release
```

The runner removes stale reports, uses the fixed read-only dependency tree with manifest installation disabled, and builds and app-local deploys GateServer, ChatServer and ResourceServer. It runs the report owners above, including ResourceStore filesystem contracts. Exact report groups and testcase counts are maintained by `scripts/windows-local.ps1`; missing reports and count drift fail the entry. CI retains `build/test-results/server_*.xml`. Resource HTTP/database and message-sync/receipt opt-in tests are documented separately and are not implied by this aggregate.

For tests that start a database or a dedicated service, see the [PostgreSQL and MySQL schema contracts](schema-migration/README.md),
[message commit](message-commit/README.md), [message synchronization](message-sync/README.md),
[receipts](message-receipt/README.md), and [resource integrations](resource/README.md).
