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
- 存单申请写入 Supabase `deposits` 表；邮件通知由 Supabase 数据库触发器调用 Resend 发送，不再使用 Web3Forms。表单不收集联系邮箱。
- 利率为演示数据，可在 `deposit.js` 的 `WEEKLY_RATE` 中调整。
- 存款管理端：<https://dlvantar.github.io/endfield-bank/deposit-admin.html>

- 管理端使用主站同款 32 位动态密钥登录，密钥每 120 秒轮换；不需要邮箱或密码。
- 管理端支持存单列表/详情、核验/开立、编辑/删除，以及活期产品参数（周利率、起止金额、中英文名称、公告）。
- 公开存单页从 deposit_settings 读取产品参数；保存设置后下一次打开页面生效。
- 密钥登录需要先在 Supabase SQL Editor 执行 [supabase-key-admin.sql](https://dlvantar.github.io/endfield-bank/supabase-key-admin.sql)，为管理端启用受限的 RLS 访问策略。
- 登录入口：<https://dlvantar.github.io/endfield-bank/deposit-admin.html>
- 存款邮件通知需要执行 [supabase-email-notify.sql](https://dlvantar.github.io/endfield-bank/supabase-email-notify.sql)，并在其中填写 Resend API Key 与收件邮箱；需要启用 pg_net。
- Resend 的 onboarding@resend.dev 测试发件人只能发送到 Resend 账户注册邮箱；其他收件地址需要先验证域名。

## 联合管理端

- 统一入口：<https://dlvantar.github.io/endfield-bank/deposit-admin.html>
- 同一 32 位动态密钥登录，包含：存单管理、活期产品参数、借款申请、借款页面管理。
- 借款页面的「管理端」入口已改为跳转此页；旧 #admin 地址会重定向。
- 借款页面管理通过内嵌的 loan-admin.html 使用同一管理会话；发布仍需要 GitHub Token。
- 借款申请支持查看列表、修改处理状态和删除。

## 存单自动计息

- 已开立存单从 alue_date 起，每满 7 天累计一周利息。
- 管理端列表显示已计息周数与累计利息；详情显示起息日、累计周数、累计利息和下次计息日。
- 按单利计算：累计利息 = 每周利息 × 已满 7 天的周数，不会自动改动存单本金。
- 管理端每分钟自动刷新；待开立/已取消存单不计息。
