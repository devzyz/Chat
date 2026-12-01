<!-- generated-by: gsd-doc-writer -->
# 构建、依赖与发布规范

## 当前基线

Windows 本地构建与 CI 使用下列工具链。表中 ZIP 是供 Windows 发布流程组装的构建制品，正式下载包按[发布单元](#发布单元)划分。

| 单元 | Windows 工具链 | 依赖方式 | Windows 构建制品 |
| --- | --- | --- | --- |
| GateServer、ChatServer、ResourceServer | Visual Studio 2022 v143、MSBuild、C++17 | 根 `vcpkg.json` manifest | 每个 Server 独立 app-local 目录和 ZIP |
| Qt 客户端 | Qt 6.5.3 MinGW、CMake、Ninja | Qt kit 与仓库内 spdlog | `windeployqt` 后独立 ZIP |
| VarifyServer | Node.js 22（CI） | `package-lock.json` + `npm ci` | JS、JSON、`node.exe` 和 `node_modules` 独立 ZIP；组装服务端包时添加协议源 |

CI 使用 quick/full 两种模式：quick 保留 Windows 构建和全部既有测试（develop 纯文档仅静态检查），
full 增加 Linux 集成/E2E 与应用打包；手动默认 full，可选 quick，专项开关启用时提升为 full。
另有仅手动触发的 performance 模式，在 GitHub Ubuntu 独立构建和测量服务端，不生成发布包。
触发与失败规则见 [CI 治理](../tests/CI-GOVERNANCE.md)。

Windows 本地操作以 `scripts/windows-local.ps1` 为统一入口，环境和命令见 [Windows 构建指南](../WINDOWS_BUILD.md)。

## C++ Server

AutoDL 的 Ubuntu 22.04 服务包通过 CI 的 `autodl` 输入选择，默认为 `skip`。
构建基线、制品、部署配置和回滚验证见 [Linux 部署入口](../scripts/deploy/README.md)。

- x64 本地默认 triplet MUST 为 `x64-windows-chat`。
- CI Release-only triplet MUST 为 `x64-windows-chat-release`，target 和 host triplet 保持一致。
- CRT MUST 使用动态链接：Debug `/MDd`，Release `/MD`。
- 第三方库默认动态链接；静态链接只能作为有记录的单库例外，禁止恢复 `x64-windows-static` 全静态方案。
- vcpkg 依赖 MUST 在根 `vcpkg.json` 声明，版本解析使用已提交的 `builtin-baseline`。
- `.vcxproj`、`.props`、`.targets` MUST NOT 添加开发者个人 include/lib/DLL 绝对路径。
- 新 Server 目标 MUST 使用统一 OutDir/IntDir 策略，不得与其他服务共享中间输出。
- Debug 和 Release 依赖名称不同的情况 MUST 用配置条件表达，不能复制项目文件。

## 依赖变更

服务端 PostgreSQL 驱动使用 PostgreSQL 许可证的 libpq，通过根 manifest 的固定基线恢复；
仅启用 OpenSSL 功能。它提供现有 MySQL JDBC 驱动无法提供的 PG 协议、参数绑定、非阻塞 I/O
和 SQLSTATE。CMake 使用 PostgreSQL::PostgreSQL，Windows 按仓库的动态链接和 app-local 规则
发布 libpq 及运行时依赖。manifest 变动会生成新的依赖缓存键；本机缺少该包时按 DG-25 单独授权恢复。

新增或升级依赖前 MUST：

1. 证明标准库或现有依赖不能合理满足需求。
2. 检查许可证及依赖在目标平台和编译器上的支持情况。
3. 明确动态/静态链接和运行时文件。
4. 更新 manifest 或 lockfile，而不是只在本机安装。
5. 在干净环境验证恢复、构建、测试和打包。
6. 评估磁盘、构建时间和 binary cache key 影响。

- 禁止提交 `vcpkg_installed`、buildtrees、packages 或 `node_modules`。
- 依赖缓存只保存 vcpkg binary archives 和包管理器下载，不缓存依赖 installed tree 或编译中间目录。
  周检另存带 SHA256 的 MSVC/SDK 工具链快照工件，日常只在临时 GitHub runner 恢复该工具链。
- Windows CI 日常使用已通过全部 Windows 检查的精确工具链；每周以新版 PowerShell/CMake/Ninja 和 runner 提供的最新 MSVC 2022/SDK 冷构建。
  此精确工具链用于 Server 原生构建；Qt 的 CMake/Ninja、其他作业的 PowerShell 仍按各自安装与最低版本合同选择。
  Linux 周检正常复用 ABI 校验的依赖缓存，显式手动 `cold_linux=true` 才跳过缓存恢复；固定 Qt kit 允许安装缓存。
  工具链选择只在 Server job 执行，不阻塞 Qt、Node、静态检查或 Linux。
  Windows 回归成功、缓存预热完成后，选择器核对四个 Windows 作业才采用候选记录；不再另存展示用批准工件。
  Linux 失败仍阻止完整回归和发布，但不阻止 Windows 工具链批准。
  日常先恢复并校验已验证 MSVC/SDK 快照，再恢复依赖缓存；快照缺失或摘要不符必须失败，不静默换用预装编译器。
  首次引导、手动刷新、保留期及升级边界见 [构建测试入口](../tests/build/README.md#validated-weekly-windows-toolchain)。
- Windows vcpkg 的 GitHub archive 下载适配器使用官方 codeload 路径，并以 port 固定的 SHA-512 校验。
  校验通过 .NET 文件流执行，不依赖子进程能自动加载 `Get-FileHash`；下载失败或摘要不符不得接受文件。
  `scripts/ci/test-vcpkg-github-asset.ps1` 在 Windows PowerShell 下覆盖命令不可用、正确摘要及失败传播。
- GitHub Release 文件先按原 repository/tag/name/browser URL 解析唯一 asset ID，再通过官方资产 API 下载；
  Windows hosted runner 启动 vcpkg 时也使用此入口。版本取自检出的 vcpkg 基线，工作流单独锁定
  x64 工具的 SHA-512；更新基线时须对照官方 Release 资产摘要重新核验。工具保存在本次 runner 的 vcpkg 目录。
  CI 调用步骤通过 `GH_TOKEN: ${{ github.token }}` 传入只读 Token，下载器仅向 Release 元数据和资产 API 添加认证头；
  codeload 不携带 Token，HTTP 重定向保留 PowerShell 默认移除认证头的行为。无 Token 的本地调用仍可匿名访问。
  仍校验固定 SHA-512，不接受缺失、重复或 URL 不匹配的资产，也不增加重试。
  Linux 四个 job 通过 `scripts/ci/install-linux-tools.sh` 调用同一下载器，
  `linux-tool-assets.json` 保持 CMake 3.28.3/Ninja 1.12.1；仅在 job 临时目录解压并验证实际版本后加入 PATH。
  CMake 摘要核对官方 `cmake-3.28.3-SHA-256.txt` 后固定，Ninja 摘要由官方 v1.12.1 资产计算；
  迁移只替换失败的 Release 下载入口，不改变工具版本、vcpkg baseline 或 installed root。
- GitHub Actions MUST 固定第三方 Action 到完整 commit SHA。

## Qt 客户端

- Windows 客户端使用 Qt 6.5.3 MinGW，Linux 发布构建使用同版本的 `gcc_64` kit。Qt 升级须单独验证。
- CMake MUST 为 3.24 或更新版本；仅当 runner 识别到生成 cache 不完整时，使用
  `cmake --fresh` 恢复 compiler/Ninja 元数据，不删除整个本地构建目录。
- 所有源码、资源、UI 和测试 MUST 通过 `chat/CMakeLists.txt` 注册。
- 不得依赖 Qt Creator 私有 kit 配置或用户目录。
- 构建后 MUST 复制 `config.ini` 和 `static/`。
- Release 包 MUST 执行 `windeployqt` 并验证至少 `Qt6Core.dll`、`Qt6Widgets.dll` 和 `platforms/qwindows.dll`。
- 仓库内 `chat/packages/spdlog` 是客户端当前构建依赖；其自带 tests/bench 不计入本项目测试结果。

## VarifyServer

- `package.json` 与 `package-lock.json` MUST 同步提交。
- CI 和可复现验证 MUST 使用 `npm ci`，不得用 `npm install` 改写 lockfile。
- Windows 的 VarifyServer 构建 ZIP 随附 Node 运行时和锁定依赖。组装最终服务端包时，仓库的协议源放在 VarifyServer 相邻的 `proto/` 目录。测试报告、开发缓存与真实凭据禁止随包发布。
- npm script 增删 MUST 同步本地入口和 CI。

## 本地与 CI 一致性

规范检查另需 Python 3.11+、固定 Tree-sitter wheels 及 PowerShell 原生解析器，
准备与执行命令见 [规范测试入口](../tests/build/conventions/README.md)。工具仅进入
`build/conventions/python`；不属于应用运行依赖，不改变 vcpkg 清单或安装树。

- 本地和 CI MUST 调用相同的 `scripts/windows-local.ps1` 任务，不得在 workflow 中维护第二套编译逻辑。
- CI MAY 通过参数覆盖临时目录、triplet 和工具根，但不得改变编译语义。
- 构建脚本 MUST 对缺失工具、版本不匹配和依赖恢复失败返回非零状态。
- workflow 新增路径或命令时 MUST 使用 GitHub runner 可用的环境变量，禁止硬编码个人盘符。
- 本地机器磁盘不足不能成为跳过干净 CI 验证的理由，但也不得强制本地重复恢复全部依赖。

## 发布单元

- Windows 的 GateServer、ChatServer、ResourceServer 构建目录 MUST 各自包含本服务的 EXE、`config.ini` 和运行所需 app-local DLL。
- ChatServer 发布目录 MUST 包含受支持的实例示例配置。
- 每个 Server ZIP 解压后不得依赖另一个 Server ZIP 的文件。
- Windows 客户端 ZIP MUST 自包含。Windows 服务端 ZIP MUST 包含 VarifyServer 运行库及其相邻 proto 目录。
- artifact 命名、目录层级和必需文件变化 MUST 同步 CI 校验与文档。

正式 tag 在 **Release** 工作流中生成并验证 Windows 和 Linux 的客户端、服务端四个独立包。
同一正式版本公开后，单独的 `latest` 只同步 Windows 客户端、Linux 服务端。手动执行 Release 为无公开写入演练。
触发规则、附件名称和回验方式见[发布入口](../tests/release/contracts/README.md)。

## 跨平台要求

根 CMake 的 `CHAT_BUILD_CLIENT` 默认关闭，Server 的 spdlog 通过既有 vcpkg manifest 提供，
不再由 `chat/` 子工程提供。`BUILD_TESTING=OFF` 可排除测试目标；完整 Linux CI preset 显式启用
客户端、测试和 hosted 工具链校验。独立服务端命令和配置回归见 [构建测试入口](../tests/build/README.md#server-only-linux-configuration)。

- 判断某次改动的跨平台支持范围时，分别核对实际执行的构建、回归和成品启动检查。[CI 触发与证据](../tests/CI-GOVERNANCE.md#十类检查的触发与证据)
- 新 Server 业务代码 MUST 避免 Win32 专用 API；不可避免时用窄平台适配层隔离。
- 文件路径使用标准库或 Boost/Qt 路径 API，禁止手工拼接平台分隔符。
- 文件名、include 和资源路径必须大小写一致。
- socket、signal、动态库和编译器差异需要平台条件时，条件 MUST 集中在构建或适配层，不得散落在业务逻辑中。

## 构建配置审核

修改 `Chat.sln`、`.vcxproj`、MSBuild props/targets、CMake、vcpkg、triplet、package files 或 workflow 时，至少执行：语法解析、个人路径扫描、静态 triplet/旧 ChatServer 路径扫描、相关构建和对应 CI job。

## Message storage runtime

The Qt client requires Qt SQL and the kit QSQLITE plugin. CMake checks the Windows driver and copies QtSql plus `sqldrivers/qsqlite.dll` beside the local application; existing windeployqt packaging remains responsible for the release bundle. See [MessageStorage](MessageStorage.md).

TLS 网关使用现有 Node 运行时，无新增 npm 依赖。发布包必须包含 `VarifyServer/tlsGateway.js`
与 `tls.config.example.json`，证书和私钥由部署方提供。TLS 测试仅在临时目录生成一天有效的测试证书：
Windows 使用 PowerShell 7/.NET CertificateRequest，Linux 使用 OpenSSL；不提交私钥或安装测试 CA。
