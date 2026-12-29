# 任务走查验证记录

本次验证使用仓库中的本地游戏夹具、模拟交易队列和临时浏览器页面。没有招募参与者，没有收集真人数据，也没有推算首次成功率、误操作次数、完成时间或放弃率。玩家能否理解报价，以及改版前后是否有改善，仍需按[观察说明](README.md)开展真实观察。

## 已运行的任务检查

在仓库根目录安装项目依赖后运行以下命令。Node.js 单进程逐文件执行，名称筛选限定为所列观察点。结果为 8 项通过，0 项失败。

```sh
TEST_JOBS=1 node --test --test-concurrency=1 \
  --test-name-pattern='a loaded save past|new network saves the current|title and account inventories|Wave upgrade prices|Large purchases can|One fiber cut covering|NOC Inspect follows|Accept and Decline in the waiting list' \
  tests/ui-2.test.js tests/persist.test.js tests/entry-flow.test.js \
  tests/operations-desk.test.js tests/noc-inspect.test.js tests/federation-4.test.js
```

| 任务 | 自动检查 | 验证结果 |
| --- | --- | --- |
| 继续旧档 | `title and account inventories`、`new network saves the current`、`a loaded save past` | 同名和改名档的搜索、排序与状态一致。建网前保存，返回能继续原网络。大网不会误触发新手教程，教学中的旧档保留步骤。 |
| 解释扩容费 | `Wave upgrade prices`、`Large purchases can` | 以签约月租为基准显示差额，执行只收一次费用。大额订单可取消，报价变更后不会按旧价成交。 |
| 处理告警 | `One fiber cut covering`、`NOC Inspect follows` | 共因中断显示两个受影响的链路。跳转到拥塞列表会清理无关筛选，端口检查打开对应城市和控制项。 |
| 审核交易 | `Accept and Decline in the waiting list` | 模拟队列中接受目标请求后保留列表，拒绝其中一笔不影响同 AS 号的另一笔。此用例不连接外部服务器。 |

## 观察表自身

```sh
TEST_JOBS=1 node --test --test-concurrency=1 tests/ux-observation.test.js
```

3 项通过，0 项失败。覆盖三类玩家和四种任务的 12 个脚本、同意开关、退出、放弃点、误操作修正、按版本归组、平均耗时、导出字段与清空。统计用输入均由测试构造。

在离线 Chromium 的 390 × 844 视口载入同一份 HTML 内容，勾选同意、开始和停止计时、确认结果并下载 JSON。页面没有发出网络请求，离开页面后汇总清空，未出现整体横向溢出。该环境限制浏览器直接访问本机文件地址，因此这一步通过浏览器测试接口载入文件内容。
