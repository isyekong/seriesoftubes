# 发布 cn_test 版本

本分支使用 [GitHub Releases](https://github.com/isyekong/seriesoftubes/releases) 和 [Cloudflare Workers 正式站](https://seriesoftubes.yuanli.moe/)。本仓库的 `version` 是游戏版本，`upstreamVersion` 是上游基线，二者分别维护。每次发布一次性增加次版本号并将修订号归零，例如 1.1.0 → 1.2.0。只在准备发布的提交中升版。标签、发布说明和正式站应指向同一提交。

## 准备和验证

1. 同步 `cn_test`。GitHub Release 保留完整的中英双语说明，在 `CHANGELOG.md` 和 `CHANGELOG.zh-CN.md` 各自的 `## [Unreleased]` 下编写，每项用 `- ` 开头。游戏内的说明另行编写，见下方规则。
2. 在仓库根目录运行以下命令。`version:cn` 同步包、锁文件、两份日志及 UTC 日期。准备一次后只需修改对应版本下的日志。检查未通过时保留本地修改，修复后重新检查。

```sh
git fetch origin refs/heads/cn_test:refs/remotes/origin/cn_test
npm ci
npm run version:cn
node scripts/cn-release.js check origin/cn_test
node scripts/cn-release.js notes
npm run i18n:check
npm test
REQUIRE_NOTES=1 npm run build
npm run perf -- --base-ref origin/cn_test
git diff --check
```

3. 修改路由时加测 `tests/speed.slow.test.js` 中的路由等价用例。检查[大网输入测量](ux-performance.md)，在本地使用同一测试源站演练旧版单档、多档、损坏档、压缩档、双标签页和断网重连。开发测试只用夹具，勿把玩家的存档上传到仓库。
4. 保留 `git rev-parse origin/cn_test` 的结果和上一版 Worker 部署标识。检查本次变更范围并提交代码、双语日志与版本文件。在已登录的 Git 和 GitHub CLI 环境运行 `npm run release:cn`。它从干净的 `cn_test` 检查快进关系和版本号，推送一次，等待 GitHub Actions 完成，并核对标签指向和两种语言的正文。等待中断时，在同一提交重试这条命令即可，不会再次推送或升版。
5. 每次推送到 `cn_test` 都会触发 `cn-release.yml`。工作流调用 `ci.yml`，运行六组常规和慢速测试、构建、翻译检查、联机中继测试。全部通过且提交仍在分支顶端时，工作流校验次版本号与中英文日志，创建 `vX.Y.0` 正式 Release。普通 `git push` 本身不会改动版本文件，建议用上述两条 npm 命令在本地提前检查。若检查失败，先查看 GitHub Actions 日志。临时故障可以在原提交上重跑失败任务。不要移动已有标签。
6. Cloudflare 收到分支推送后独立构建和部署，可能在 GitHub 完成全量测试之前上线。发布前在本机复测受影响的慢速用例，发布后分别确认两边的结果。遇到影响游戏或存档的问题，按下文回退 Worker。

## 游戏内更新说明

- 只写玩家能感受到的玩法变化、操作改进和问题修复。分支名、上游版本、提交标题、部署与发布流程、内部复测、测试数量和开发工具都留在仓库。中英文和其他语言遵守相同规则。
- 在 `releases/X.Y.0.json` 中为本版单独写玩家文案。每种语言用一组纯文本条目，至少包含 `en` 和 `zh`。在游戏内可切换版本和语言，未提供的语言回退到英文。构建时内置最近五个有玩家说明的往期版本，历史记录也只读取这些文件。
- 只调整后台或开发流程时，跳过本版 JSON 文件。游戏不弹出更新说明，仍可手动翻阅往期。需要让玩家手动查阅本版说明但不在开局时弹窗时，增加 `"announce": false`，参见 [1.3.0](../releases/1.3.0.json)。新版本仍可正常检测和安装。
- 校验会检查语言、空条目和常见发布指令。发布前检查游戏内各语言的说明、更新横幅、历史切换和离线显示。不从 GitHub 文案或提交标题自动补齐玩家说明。

## 检查部署

Cloudflare 关联的生产分支是 `cn_test`。确认提交上的 Workers 构建成功，再读取 `https://seriesoftubes.yuanli.moe/version.json?t=当前时间`，逐一核对 `version`、`commit`、`build`、`locales.zh` 和 `locales.en`。检查主页、`/sw.js`、`/i18n/zh.js` 和 `/api/health`。在已开的游戏里点击更新，确认本地已成功落盘，再核对网络名与游戏日期。GitHub 发布成功和网页部署成功要分开确认。

## 保留进度与回退

- 1.1.0 沿用 1.0.0 多存档索引与压缩格式，新增可选的生涯、委托和联机周报字段。本版未要求清库或改变云存档记录格式。旧版不执行新玩法，在旧版再次保存可能丢失新字段。降级前先导出每个受影响的存档，保留原始文件和版本。不要清除浏览器的站点数据。
- 更新会等待当前网络的保存回执。写入失败、切换存档或另一标签接管时停止刷新。在拥有写权限的页面重试或导出。损坏副本保留以便导出，切勿用空档覆盖。云端有冲突时优先保留两份。断网时可用旧版缓存，重连后再更新。
- 出现严重问题时，在 Cloudflare 控制台选择本项目 Workers 的部署历史，核对提交并回退到上一份兼容的部署。回退前确认 Durable Objects 迁移及绑定兼容。保留 D1、R2、联机数据及现有标签，勿对分支强推。回退后复核版本、缓存和旧档加载。此时已打开的新版不会自动降级，备份后重新载入页面。修正版本继续增加次版本号。
- 1.3.0 仅调整更新说明，上一份生产提交为 [65e74955](https://github.com/isyekong/seriesoftubes/commit/65e74955716b2d761598b8b5aed5a2952c94b91a)。
- 1.2.0 沿用 1.1.0 的存档格式，上一份生产提交为 [609138e9](https://github.com/isyekong/seriesoftubes/commit/609138e95d11951a2fc96b98ea8fc78c6376fe74)。
- 1.1.0 的前一份生产提交为 [410db494](https://github.com/isyekong/seriesoftubes/commit/410db49485dead1598d6a764bb81d21a090b6a53)。若须本地重建，可从该提交独立检出并依照其锁文件构建。

## 存档回退演练

使用[性能测量](ux-performance.md)中的方法准备两个发行构建。旧构建目录放到 `$work/base`，新构建目录放到 `$work/head`。版本号须不同。下面的命令仅访问临时本机页面，不操作生产账号。

```sh
node scripts/upgrade-check.js "$work/base" "$work/head" "$work/upgrade.json"
```

脚本在 Chromium 的独立临时配置中使用同一个 localhost 端口切换目录。因正式页面只在 HTTPS 下自动注册离线缓存，测试在本机显式注册各版本原样构建的 Service Worker。报告写入最后一个参数指定的文件，包含模拟存档的核对字段及缓存版本。若 Chromium 在其他路径，指定 `PERF_CHROME`。

在 Chromium 156 中分别完成 1.0.0 → 1.1.0 → 1.0.0 和 1.1.0 → 1.2.0 → 1.1.0 两轮演练。每轮 21 次比对中有 7 次在离线状态执行。两页分别保存普通档和压缩档，在同一页压缩期间再次更名并请求更新，重载得到最后一次更名。故意损坏的测试档仍保留原始数据。旧单档迁移和新网络回退后均能重新载入。压缩档增加 110 万字符的测试字段触发原生 gzip。该演练不覆盖 Safari、生产 HTTPS 自动注册或在线账号。
