# Discord 登录启用指南

当前状态：代码与数据库迁移已准备，**尚未上线**。原因是这个 Supabase 项目目前：

- Discord Provider：关闭
- 新用户注册：关闭

在这两项完成前直接上线会把借款和存款申请入口锁死，因此需要先完成下面的后台设置。

## 1. 创建 Discord 应用

1. 打开 <https://discord.com/developers/applications>
2. New Application，名称可填 `Endfield Settlement Bank`
3. 左侧 OAuth2
4. Redirects 添加：

   ```text
   https://qydnwxnpcmroktxcpgjf.supabase.co/auth/v1/callback
   ```

5. 记录 `Client ID` 和 `Client Secret`

## 2. 在 Supabase 开启 Discord Provider

打开：

<https://supabase.com/dashboard/project/qydnwxnpcmroktxcpgjf/auth/providers>

找到 Discord：

- Enable
- 填入 Discord 的 Client ID / Client Secret
- 保存

然后打开：

<https://supabase.com/dashboard/project/qydnwxnpcmroktxcpgjf/auth/url-configuration>

设置：

- Site URL：`https://dlvantar.github.io/endfield-bank/`
- Redirect URLs：`https://dlvantar.github.io/endfield-bank/**`

## 3. 允许新 Discord 用户注册

打开：

<https://supabase.com/dashboard/project/qydnwxnpcmroktxcpgjf/auth/providers>

在 Authentication 设置中启用：

- Allow new users to sign up

当前项目是 `disable_signup = true`，如果不打开，任何新的 Discord 用户都无法登录。

## 4. 先执行安全准备 SQL

在 Supabase SQL Editor 先执行：

`supabase-discord-auth-prep.sql`

这一步只增加可空列、`profiles` 和 auth 用户触发器，不改插入策略，因此**不会影响当前线上申请**。可以马上执行。

确认完成后再配置 Discord Provider；前端部署前必须已有这些列。

## 5. 部署 Discord 前端

把 `supabase-config.js` 中的：

```js
discordAuthRequired: true
```

保持为 `true`，并部署以下文件：

- `supabase-config.js`
- `supabase-auth.js`
- `discord-auth.css`
- `deposit.html`
- `deposit-en.html`
- `deposit.js`
- `index.html`
- `en.html`
- `deposit-admin.html`
- `deposit-admin.css`
- `deposit-admin.js`

部署并确认 Discord 登录可用后，最后执行：

`supabase-discord-auth-lockdown.sql`

这一步才会：

- 建立申请身份触发器
- 移除匿名插入
- 增加仅登录用户可插入的 RLS
- 保留所有旧申请记录
- 保留动态密钥管理端策略

不要在部署前端之前执行 lockdown，否则旧页面会暂时无法提交。

## 验证清单

- 未登录时点击提交，会停留在 Discord 登录提示
- Discord 授权后回到原页面，显示头像和用户名
- 存款申请写入 `user_id`、`discord_id`、`discord_username`
- 借款申请写入相同身份字段
- 管理端借款/存单列表显示 Discord 身份
- 旧记录显示“未绑定 Discord”
- 未登录直接调用 Supabase REST 插入会被 RLS 拒绝
- 动态密钥管理端仍能正常登录和操作

## 6. 执行安全加固 SQL

在确认 Discord 登录和申请提交正常后，执行：

`supabase-security-hardening.sql`

它会增加管理操作审计、申请频率限制，并把新建管理会话缩短到 4 小时。
