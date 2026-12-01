# Qt 客户端测试

从仓库根目录运行客户端回归：

```powershell
.\scripts\windows-local.ps1 -Task RunClientTests -Configuration Release
```

本地入口与 Windows CI 的 `client-release` 作业均按 CTest 标签执行。
`build/test-results/` 下的 `client_unit.xml`、`client_component.xml` 和 `client_integration.xml`
分别记录各层结果。测试在 [CMake](../CMakeLists.txt) 中显式注册，报告的预期数量由
[Windows 运行脚本](../../scripts/windows-local.ps1) 核对。

## 按模块查找测试

| 模块 | 验证范围 |
| --- | --- |
| [auth-flow](auth-flow/README.md) | 注册、登录和重置的界面与状态转换，重复或迟到的结果 |
| [http-transport](http-transport/README.md) | Gate HTTP 请求、超时、取消与响应边界 |
| [tcp-transport](tcp-transport/README.md) | Chat TCP 连接、分帧、写入与断线重试 |
| [network-state](network-state/README.md) | 帧解码器处理分段读取、连续帧、字节序与长度限制 |
| [session-driver](session-driver/README.md) | 使用生产登录流程的独立客户端进程与控制通道 |
| [session-reset](session-reset/README.md) | 账号切换、登出、连接中断、待发批次与重试 |
| [message-model](message-model/README.md) | 消息状态、历史分页与委托布局 |
| [message-storage](message-storage/README.md) | SQLite 持久化、同步游标与回执 |
| [composer](composer/README.md) | 输入草稿、提交、上传失败与用户搜索 |
| [list-view](list-view/README.md) | 会话、联系人等列表的悬停、滚动与触底通知 |
| [local-avatar](local-avatar/README.md) | 头像裁剪、保存、迁移与账号隔离 |
| [resource-transfer](resource-transfer/README.md) | 默认回归覆盖会话提醒和搜索控件。完整上传、续传和头像发布通过该模块的独立 HTTP 入口验证 |
