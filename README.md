# Endfield Settlement Bank · GitHub Pages

公开地址：**https://dlvantar.github.io/endfield-bank/**

这是终末地联合结算银行的静态演示页。页面为单文件 `index.html`，不依赖构建步骤；`data.json` 是公开数据的云端来源。

## 数据如何保持一致

- 公开页面启动时从同源的 `data.json` 读取云端数据；所有访客看到的是同一份 JSON。GitHub Pages 会在 data.json 更新后自动重新部署。
- 管理端（页面右上角「管理端」）的「保存并发布」会通过 GitHub Contents API 把完整数据写回本仓库的 `data.json`。
- 写入需要一个**细粒度 GitHub Token**，只保存在当前页面会话中，不会写入仓库：
  1. 打开 <https://github.com/settings/personal-access-tokens/new>。
  2. 只选择本仓库 `dlvantar/endfield-bank`。
  3. 权限选择 **Contents → Read and write**，设置较短有效期。
  4. 管理端 →「数据维护」→ 填入 Token →「保存并发布」。
- 页面仍使用独立程序 **EndfieldKeygen.exe** 生成的 120 秒动态密钥进入管理端。该程序不在本仓库中，网页也不再提供生成器入口。

## 重要说明

管理端门禁是纯前端验证，页面源码包含验证算法，因此它只是演示门禁，不是服务端鉴权。真正的写入保护来自上面的 GitHub Token；Token 不进入公开页面。

公开数据中的所有贷款、金额和账户均为演示数据，修改会立即影响所有访客看到的页面。
## 借款申请邮件

- 公开页面的借款申请在通过表单校验后，通过 **Web3Forms** 发送到配置的审核邮箱；页面只保存公开的 Access Key，不暴露收件地址。
- 邮件包含申请编号、申请人、公司代码、金额、期限、利率、预计总还款、用途和提交时间。
- Web3Forms 免费额度为 250 封/月。如果没有收到邮件，请检查垃圾箱，并将 `web3forms.com` 加入安全发件人。
- 表单包含隐藏的 honeypot 字段做基础防垃圾；公开演示页不建议收集真实敏感信息。若 Access Key 被滥用，可在 Web3Forms 后台重新生成并替换 `index.html` 中的 key。
## 中文 / English

- 中文主页：<https://dlvantar.github.io/endfield-bank/>
- English public page：<https://dlvantar.github.io/endfield-bank/en.html>
- 两种语言顶栏都提供切换入口；英文页只包含公开页面，不包含管理端。
- 公开页面字体整体放大约 15%，管理端保持中文界面。

## 活期存单 / Demand Deposits

- 中文存款页：<https://dlvantar.github.io/endfield-bank/deposit.html>
- English deposit page：<https://dlvantar.github.io/endfield-bank/deposit-en.html>
- 两个主页页脚分别提供「活期存单 / DEMAND DEPOSIT」和「Demand Deposits」入口。
- 固定周利率 **2.00%**，不提供存期选择；所有存单均为活期存单，按周计息、可随时支取。
- 起存 100,000 DC，单笔上限 10,000,000 DC；页面试算每周预计收益。
- 存单申请通过 Web3Forms 发送至银行审核邮箱；表单联系邮箱会作为 Reply-To。
- 利率为演示数据，可在 `deposit.js` 的 `WEEKLY_RATE` 中调整。
- 存款页目前没有管理端，存单记录只通过邮件发送。若需要可查看/编辑所有存单的后台，需要新增云端存储与鉴权。
