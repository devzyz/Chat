# 规范检查器回归

所属：Architecture / Unit（Git 格式与 C++/Qt/JS AST）、Integration（原生 PowerShell、
隔离 Git 历史与头文件契约）。测试入口显式注册 `test_conventions.py`，不依赖全仓发现。
临时 Git 提交仅发生在测试自建目录，不操作工作仓库的索引、分支或提交。

从仓库根目录首次准备检查工具，需要 Python 3.11+、Git 及 PowerShell 5.1 或 7：

```powershell
python -m pip install --disable-pip-version-check --no-deps --only-binary=:all: --target build/conventions/python -r scripts/conventions/requirements.txt
```

三项 Tree-sitter 工具固定版本，仅安装到忽略的 `build/conventions/python`，不修改应用依赖、
vcpkg 或全局 Python 环境。无兼容 wheel 时安装失败，不自动从源构建或换版本。
本地检查命令不隐式下载；Windows CI 的 static-check 显式准备相同工具。

```powershell
.\scripts\windows-local.ps1 -Task RunConventionTests
.\scripts\windows-local.ps1 -Task CheckConventions -ConventionBase origin/develop
.\scripts\windows-local.ps1 -Task AuditConventions
```

`CheckConventions` 默认比较 HEAD 与整个工作区，包含未暂存及未跟踪代码；指定基线可检查整个任务。
CI 从事件 JSON 读取 PR/push 的 SHA、来源分支及标题，使用共同祖先定位源码增量，
commit 范围排除目标分支已包含的提交及固定历史祖先。缺失对象、依赖或解析失败均返回非零。
标题 `edited` 事件会重跑。schedule/手动事件明确报告没有新增 Git 范围，仍运行检查器回归及所选 CI 模式（定时固定 full，手动默认 full）。

`AuditConventions` 输出 `build/conventions/audit.json`，含每目录文件/对象数、每项路径/行号/原因、
解析失败及未支持文件清单。其退出 0 只表示审计文件生成成功，输出为 `AUDIT (not a pass)`，
不能当成零欠账或增量门禁通过。目录覆盖和欠账归属见 [治理计划](../../../docs/plans/CodeConventions.md)。

## 保护行为

- 合法/非法分支、普通/squash、真实 merge、revert、breaking 和发布标题；标题编辑、push 新分支、
  固定历史豁免、非法 PR 元数据不执行命令。
- 窗口布局和 RPC 标题中的 `fit`、`serve` 祈使动作合法，过去式、进行时和错误拼写仍拒绝。
- 恢复加固标题中的 `harden` 合法；`hardened`、`hardening` 和 `hardenn` 仍拒绝。
- C++ 重载、default/delete、转换运算符、类归属、直接头文件及同文件声明契约、歧义重载。
- Qt 信号槽/emit/foreach、经 `.ui` 核对的自动槽、QTest 入口；GTest 用例及其内层回调、WINAPI 和花括号默认参数。
- 框架夹具、显式声明合同来源的 Connector/C++ 替身及 JS 匿名类保留合法形式，职责说明仍检查。
- JS 具名函数、方法及匿名回调；PowerShell 原生函数/脚本块、帮助与 token 比较；待检查脚本从不执行。
- C++ 与 JS 回调可以在所属表达式上方说明，例如条件中的字符校验、Promise 构造和展开项。链式方法分别读取各自的说明，集合中的多个回调分别检查。
- 注释/空白不扩大历史治理范围；新增或代码变化必须检查；错误语法与未知声明宏不能伪报通过。
- 凭据形状 diff 检查区分原样赋值与新增值，覆盖重复副本、跨文件复制及运行时表达式。

本地与 CI 共用同一 Python 实现及 PowerShell 入口。任何断言失败或检查器非零退出都会使 static-check
失败，继而阻断现有 Windows 汇总；不新增悬空 Required Check，不计入业务 JUnit 报告数量。
语义、所有权和线程真实性仍需评审；支持边界见 [CI 治理](../../CI-GOVERNANCE.md#12-规范检查合同)。

## C++ 排版

在仓库根目录运行以下命令。入口先用固定版本的 clang-format 检查[代码块样例](fixtures/cpp-block-layout.cpp.txt)，
再检查全部受 Git 跟踪的自有 C++ 源码、头文件及测试。样例固定了空构造函数、析构函数和回调的 `{}`，
以及有内容的函数、回调、分支和异常断言块的多行排版。样例不符合根配置时，入口返回非零。

指定 `--write` 时同样先检查样例，通过后才批量排版源码。第三方包、生成文件及用户维护的 `tests/auto/` 在清单之外。

```powershell
python -m pip install --no-deps --only-binary=:all: --target build/conventions/formatter clang-format==19.1.5
python scripts/conventions/cpp_format.py --binary build/conventions/formatter/clang_format/data/bin/clang-format.exe
```

已安装 clang-format 19.1.5 时可通过 `--binary` 指定其路径，或直接使用 PATH 中的同版本程序。
