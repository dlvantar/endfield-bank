# Endfield Settlement Bank · GitHub Pages

公开地址：**https://dlvantar.github.io/endfield-bank/**

这是终末地联合结算银行的静态演示页。页面为单文件 `index.html`，不依赖构建步骤；`data.json` 是公开数据的云端来源。

## 数据如何保持一致

- 公开页面启动时从 `raw.githubusercontent.com/dlvantar/endfield-bank/main/data.json` 读取云端数据；所有访客看到的是同一份 JSON。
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
