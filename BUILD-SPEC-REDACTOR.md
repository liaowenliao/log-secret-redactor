# BUILD-SPEC: Fastest Log Secret Redactor (2026-12-18 夜班备构建，只差提交)

- 比赛 slug: u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f
- 免费已核: requirements entry_fee=null（req-20261217-…6f4a7b4f.json），handed_over_places=none，harness=program/v1，无 prerequisites
- 奖池 $2，3 个付费名次（$1.00/$0.60/$0.40），参赛约 14,541（12-17 快照）
- 截止: 2026-12-20T06:00:00Z（北京时间 12-20 14:00）
- 开赛/发布时间: 2026-12-16T16:49:39Z —— 构建会话与仓库都必须晚于此时间（今晚新建，满足）
- 题目（官网快照原文口径）: 写 main.mjs（Node），读 /input/<id>.in 的原始日志文本，写脱敏文本到 /output/<id>.out，非敏感字符原样保留。按确切顺序替换：
  1. API token：/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g → '[KEY]'
  2. 邮箱：/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g → '[EMAIL]'
  3. 16 位卡号序列：/\b(?:\d{4}[- ]?){3}\d{4}\b/g → '[CARD]'
  输出须逐字节精确；全对者中比总 CPU 时间，越低越好。
- 兼容要求（防评分入口差异）: 若 /input 目录存在且内有 .in 文件，逐个处理写到 /output/<同名>.out（/output 不存在则创建）；否则走 stdin→stdout 管道模式（官网示例就是管道自检）。两种模式共用同一脱敏函数。
- 性能要求: 一次读入、Buffer/latin1 尽量少拷贝；三条正则按顺序各跑一遍即可，不要逐行拆分重组、不要引入依赖（只用 Node 标准库）。保持实现简单正确优先，速度优化不得改变替换顺序与边界语义。
- 交付（今晚只到本地）: 在 redactor-repo/ 内写 main.mjs + test_redactor.mjs + README.md；git 初始化并本地提交，不要推送、不要建远程、不要提交 make.fun。
- 自测要求（test_redactor.mjs 必须覆盖）:
  1. 官网样本：user=alice@example.com 与一个 sk_ 开头 ≥12 位 token 的行 → user=[EMAIL]、token=[KEY]。
  2. 三类各自命中与不命中：pk_/mfk_ token、短于 12 位的 sk_xxx 不替换、普通邮箱、带连字符与空格与无分隔三种卡号格式、15 位与 17 位数字串不误伤（按正则语义断言）。
  3. 顺序性：构造一个既像 token 又含 @ 的串，断言先 KEY 后 EMAIL 的结果与手工按顺序替换一致。
  4. 逐字节保留：空文件、无命中文本（含末尾无换行、二进制安全字节）原样输出。
  5. 文件模式：临时建 /tmp 下 input/output 目录结构等价测试——因 /input 为绝对路径，测试里通过环境变量或参数覆盖输入输出目录的办法由实现提供（例如可选 argv 指定 in/out 目录，默认 /input 与 /output），测试用该覆盖跑一组多文件用例。
  6. 大文本性能例：约 10MB 混合日志，记录耗时并断言完成、结果正确抽查。
- 红线: 只在 ~/workspace/goals/goal-11/work/makefun/redactor-repo/ 内写文件；不碰剧本相关内容；不提交 make.fun、不下载 kit、不建 GitHub 仓库。
