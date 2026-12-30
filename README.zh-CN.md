# PluralDeck

**6 条测试全部通过，却漏掉了一处波兰语用词错误。**

[试用中文版](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#zh) · [直接比较两个页面](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#pickup-zh) · [对比版本](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#compare-zh) · [English](README.md) · [单文件离线版](index.html)

给 PluralDeck 一组界面文案、翻译、允许的输入和已有用例，它会找出还没测到的 ICU MessageFormat 分支。你可以查看各语言的实际显示文字，试着只改一个值，或导出一组较小的用例交给界面测试。支持浏览器、命令行和 GitHub Actions。

[![6 条用例覆盖了 33 个可达分支中的 32 个。把取书数量从 12 改成 22，就能覆盖自助柜提示里漏掉的波兰语分支。](docs/locker-zh.png)](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#zh)

## 改一个数字就能复现

1. 打开示例，默认载入[图书馆取书](examples/locker.json)。原有用例跑过了三种语言的每条文案，却漏掉一个分支。
2. 点「查看各语言改动」。第 02 条从 12 本改成 22 本，9 条文案中有 5 条显示文字改变，2 条经过不同的分支。原来的自助柜词形仍有第 03 条覆盖。
3. 点「修改用例 02」，覆盖率变成 33/33。撤销，再锁定 02 和 03。最少数量从 6 条变成 7 条。点「为什么最少要 7 条？」查看原因。

英语里 12 和 22 都用复数。波兰语里，12 走 `many`，22 走 `few`。原来已有一条 **前台** 取 22 本书的用例，但 **自助柜** 的提示包含另一个复数选择器。它还没走过 `few`。

| 方案 | 用例 | 保留原用例 | 已覆盖的可达分支 |
| --- | ---: | ---: | ---: |
| 原有用例 | 6 | 6 | 32 / 33 |
| 全部保留 | 7 | 6 | 33 / 33 |
| 精简 | 6 | 5 | 33 / 33 |
| 锁定 02、03 后精简 | 7 | 6 | 33 / 33 |

## 直接测页面

[取书对照页](examples/pickup.html)独立实现了两个版本的界面，旧版故意留了一个错误。点「原用例 02」看 12 本时的提示，再点「修改建议」查看 22 本时的区别。

[![两个页面的取书标题相同，旧版提示把 książki 写成了 książek。](docs/pickup-zh.png)](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#pickup-zh)

[Playwright 示例](examples/check_pickup.py)会按导出的用例选择取书数量、方式、凭证和语言，再逐条核对页面文字。

| 输入 | 每版界面核对的文字 | 旧版错误 | 修复后错误 |
| --- | ---: | ---: | ---: |
| 原有 6 条 | 54 | 0 | 0 |
| 精简 6 条 | 54 | 1 | 0 |
| 全部 96 种输入 | 864 | 12 | 0 |

```sh
python -m pip install playwright
python -m playwright install chromium
python examples/check_pickup.py --all
```

覆盖一个分支，只能说明选定输入可以走到它。翻译是否正确、文字是否被截断，还需要对照可信预期、真实界面或人工审阅结果来判断。

## 两版都覆盖 18/18，用户会看到相同的文字吗？

[试试三个通知开关](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#compare-zh)。物流、收据和优惠都能分别选邮件或短信。旧版和新版各测了两条用例，全部邮件和全部短信。两条用例的文字都没有变化，**8 种设置中却有 6 种会看到区别**。

[![输入 03 把收据设为短信。新版的中文物流提示也跟着改成了短信。](docs/versions-zh.png)](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#compare-zh)

1. 点输入 03。只有收据选了短信，新版的中文物流提示却也显示短信。切到英文，三条文案都一样。
2. 点「为什么要补 2 条？」。新版中文文案依次读取了下一个开关。只有两种渠道，三个开关里至少两个相同，一次最多能看出两处错接。两条混合设置可以看全三处。
3. 点「补入 2 条用例」。现在每一处变化都有用例能发现，仍有 6 种设置的显示文字不一致。再点「接回正确开关」，变化数才降为 0。

对比时用新版项目作主文件，旧版放在 `--before` 后。默认只显示[统计](examples/alerts.delta.json)。明细含实际文字。`--format project` 保留原用例和锁定项，补入建议测试。

```sh
node pluraldeck.cjs examples/alerts.after.json --before examples/alerts.before.json
node pluraldeck.cjs examples/alerts.after.json --before examples/alerts.before.json --format changes
node pluraldeck.cjs examples/alerts.review.json --before examples/alerts.before.json --check-unseen
```

最后一条命令通过。换成 `--check` 会退出 1，因为文字确实变了。[对比指南](docs/guide.zh-CN.md#对比版本)还介绍如何对比真实词典，以及为什么要单列输入、语言和键的增删。

## 用例没改，为什么能达到 100%？

[打开「缩小范围」示例](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#scope-zh)。[修改后的项目](examples/locker.narrow.json)保留全部六条用例，但排除了在自助柜领取 2、3、4、22、23、24 本书的情况。每个数量有两种凭证。删去这 12 种组合后，再也触发不了自助柜提示里的波兰语 `few` 分支，覆盖率就成了 **32/32**。

点「查看被排除的分支」，再点「恢复 96 种状态」。遗漏重新出现。把用例 02 改成 22 本，就能在完整范围内达到 **33/33**。

[用 BuildSlip 同时检查两个数字](https://damienharry.github.io/DamienHarry/demos/buildslip/#icu-zh)。导出「统计」，或把命令行默认输出保存到文件。参考可信版本设置可达分支下限。数量相同的两组分支仍可能不同，请同时检查文案和取值调整。

## 换成自己的项目

在 [index.html](index.html) 的 GitHub 页面点 **Download raw file**。保存到本机后打开。在主界面点铅笔，再点「最小示例」，或粘贴下面的 JSON。

```json
{
  "format": "pluraldeck/1",
  "domains": {"n": [0, 1, 2]},
  "messages": {
    "en": {"cart": "{n, plural, =0 {Empty} one {# item} other {# items}}"},
    "zh-CN": {"cart": "{n, plural, =0 {空} other {# 件}}"}
  },
  "tests": [{"n": 1}]
}
```

已有用例只覆盖两个分支。再测 `0` 和 `2` 即可补齐剩下三个。点「精简 → 导出 → 回放用例」保存输入、预期文字和分支路径。要在下次打开时继续改动，选择「可编辑项目」。

已有分语言的词典时，可以同时选择[配置文件](examples/screen.json)、[en.json](examples/en.json) 和 [zh-CN.json](examples/zh-CN.json)。配置中的 `paths` 用 JSON Pointer 指定要检查的字符串，其余内容不会写进项目。

## 命令行

使用有完整 ICU 数据的 Node.js 22.12 或更高版本。仓库已经包含命令和运行时，无需安装依赖。

```sh
node pluraldeck.cjs examples/locker.json --zh
node pluraldeck.cjs examples/locker.json --format fixtures --output cases.local.json
node pluraldeck.cjs examples/locker.json --replay cases.local.json --check
node pluraldeck.cjs examples/screen.json --catalog en examples/en.json --catalog zh-CN examples/zh-CN.json --format report
```

- `--check` 检查已有用例，或 `--replay` 指定的用例。原始图书馆项目退出码为 1，[精简用例](examples/locker.expected.json)回放为 0。生成新方案不会抹去已有用例的缺口。
- 默认输出 `counts` 统计。`--format report` 输出选项、源码位置和方案。指定 `--format fixtures` 或 `--format project` 时，`--plan` 可选 `saved`、`append` 或默认的 `compact`。
- `--output FILE` 只创建新文件。`--zh` 使用中文提示。输入或参数有误时退出码为 2，回放不一致时为 1。

## GitHub Action

在本仓库检出后，可以参考[验证流程](.github/workflows/verify.yml)直接使用 `uses: ./`。在其他仓库使用时，把它改成 `DamienHarry/pluraldeck@<已审阅的完整提交哈希>`，并指定自己工作区内的项目路径。

```yaml
name: Check translations
on: [push, pull_request]
permissions:
  contents: read
jobs:
  coverage:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: ./
        with:
          project: examples/locker.json
          replay: examples/locker.expected.json
          language: zh-CN
```

去掉 `replay` 就会检查项目里的原有用例。设置 `check: "false"` 可只报告漏测，输入有误或回放不一致仍会失败。工作流输出只含数字和布尔值，汇总只展示统计。见[输入和输出](action.yml)。

## 怎么计算

每种语言、每条文案、每处选择器里的每个选项都独立计数。同一条用例会对所有语言和文案运行。范围外选项会在分支图中列出原因。ICU 语法要求的 `other` 需要保留，即便当前取值触发不了它。

- [照片冲印](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#prints-zh)有四组二选一设置。四条用例的 1,820 种组合都不能完整覆盖。五条用例的 4,368 种组合中有 16 种可行，最多能保留原有四条中的三条。
- [活动签到](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#invites-zh)展示超出数量范围、与上层条件冲突、被规则排除三种情况，包含偏移量、序数和富文本。

「精简」优先减少用例总数，再尽量复用已有输入。搜索触及上限时会标注上下界。此时方案可以完整覆盖所有可达选项，但仍可能有更小的方案。详见[格式与算法](docs/guide.zh-CN.md)。

## 隐私与开发

离线页在内存中读取文件，无统计跟踪、外部脚本和持久存储。只有「统计」会省略文案、键名和参数值。数量仍可能透露项目规模，分享前请检查。见[安全边界](SECURITY.md)。

```sh
npm test
npm ci --ignore-scripts
npm run check
node dev/compare.mjs
node dev/delta.mjs
```

[源码](src/core.mjs)集成了 FormatJS 的 ICU 解析器和格式化组件，并保留[第三方许可](THIRD_PARTY.md)。本项目原创部分采用 [MIT](LICENSE) 许可。欢迎[参与维护](CONTRIBUTING.md)。
