# Email-Management-Panel

邮箱管理面板 + 邮件 API 服务端（支持 WebUI 登录鉴权）。

- 项目地址：<https://github.com/laijunquan216/Email-Management-Panel>
- 支持系统：Ubuntu / Debian

---

## 一键安装（推荐）

你说得对，手动部署太麻烦。现在直接提供一键脚本：

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/laijunquan216/Email-Management-Panel/main/scripts/install.sh)
```

> 如果你是从本地仓库执行，也可以：
>
> ```bash
> chmod +x scripts/install.sh
> ./scripts/install.sh
> ```

### 一键脚本会做什么？

- 自动安装运行依赖（Node.js 20、git、build-essential、pm2）
- 自动拉取/更新项目代码
- 自动安装后端和前端依赖并打包 Web
- 安装时可交互设置：
  - 服务端口（默认 3000）
  - WebUI 登录密码（可留空）
  - Nginx 反向代理（可选，支持跳过；仅选择时才安装/配置 Nginx）
- 自动用 PM2 后台常驻启动，并尝试设置开机自启

---

## 环境变量（精简版）

`.env` 示例：

```env
## WebUI 登录密码（为空则关闭 WebUI 鉴权）
WEBUI_PASSWORD=

## Redis 配置
USE_REDIS=0
REDIS_HOST=localhost
REDIS_PORT=50002

## 服务端口
PORT=3000

## 数据库配置（用于持久化邮箱配置）
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_DATABASE=email_panel
DB_WAIT_FOR_CONNECTIONS=true
DB_CONNECTION_LIMIT=10
DB_QUEUE_LIMIT=0

## 敏感字段加密密钥（建议32字节随机值，支持base64）
DATA_ENCRYPTION_KEY=
```

> 若 MySQL 未配置或不可用，系统会自动降级到文件存储：`data/mail_accounts.json`（同样会对敏感字段加密）。

### 关于 `API_PASSWORD`

你提得很对：这个项目当前主要是 WebUI 场景，`API_PASSWORD` 会增加使用复杂度，且容易和邮箱密码概念混淆。**已移除 API_PASSWORD 机制**，只保留 WebUI 登录鉴权（`WEBUI_PASSWORD`）。

---

## 常用运维命令

```bash
pm2 status
pm2 logs email-panel
pm2 restart email-panel
pm2 stop email-panel
```

---


## GitHub 更新后，服务器如何更新面板

如果你在 GitHub 上改了代码，服务器上执行以下命令即可更新：

```bash
cd ~/Email-Management-Panel
git pull --ff-only
npm install
cd web/MS_OAuth2API_Next_Web && npm install && npm run build && cd ../../
pm2 restart email-panel
```

### 常见补充
- 只改了前端：至少要执行 `npm run build` 并重启 PM2。
- 改了 `.env`：改完后执行 `pm2 restart email-panel` 生效。
- 不确定服务状态：执行 `pm2 status`、`pm2 logs email-panel`。

---

## API 文档

### 1) 获取最新的一封邮件
- 方法：`GET/POST`
- URL：`/api/mail_new`
- 必填参数：`refresh_token`、`client_id`、`email`、`mailbox`
- 可选参数：`socks5`、`http`

### 2) 获取全部邮件
- 方法：`GET/POST`
- URL：`/api/mail_all`
- 必填参数：`refresh_token`、`client_id`、`email`、`mailbox`
- 可选参数：`socks5`、`http`

### 3) 清空邮箱
- 方法：`GET/POST`
- URL：`/api/process-mailbox`
- 必填参数：`refresh_token`、`client_id`、`email`、`mailbox`
- 可选参数：`socks5`、`http`

### 4) 代理测试
- 方法：`GET/POST`
- URL：`/api/test-proxy`
- 必填参数：`refresh_token`、`client_id`、`email`、`mailbox`（可传任意字符串）
- 可选参数：`socks5`、`http`

---

## 手动安装（可选）

如果你不想用一键脚本，也可按以下手工部署：

```bash
git clone https://github.com/laijunquan216/Email-Management-Panel.git
cd Email-Management-Panel
npm install
cd web/MS_OAuth2API_Next_Web && npm install && npm run build && cd ../../
npm run start
```

---

## 恢复过期 Outlook 邮箱授权（设备码登录）

此功能只恢复你已经有权使用、且已导入面板的邮箱；不会用邮箱密码绕过微软验证。
微软仍可能要求验证身份或补充恢复邮箱；授权并不保证永久有效。

### 1. 在微软注册自己的应用（一次性）

打开 https://entra.microsoft.com/ ，在一个你能管理应用注册的租户中选择“应用注册 → 新注册”。
- 支持的账户类型：**任何组织目录中的账户和个人 Microsoft 账户**（如 Outlook.com）。
- API 权限 → Microsoft Graph → **委托的权限**：`User.Read`、`Mail.Read`。由用户在授权时同意相应权限。
- 身份验证 → **允许公共客户端流**：启用。设备码流不需要客户机密码。
- 复制应用程序（客户端）ID。**不要使用卖家/Thunderbird 的客户端 ID 作为自有应用 ID**。

如果当前微软账户无法管理应用注册，需要先创建或获取可管理的 Entra 租户；普通 Outlook 邮箱的登录权限并不自动等于应用注册权限。

### 2. 安全地配置服务器

在部署目录的 `.env` 中添加（示例；替换为你实际注册的 ID）：

```env
MS_OAUTH_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
WEBUI_PASSWORD=使用强密码
```

请确保面板通过 HTTPS 访问并限制访问权限；面板可读取邮箱内容及授权令牌。
编辑完毕后执行 `pm2 restart email-panel`。请不要把包含秘密的 `.env` 提交到 GitHub。
若使用原一键安装脚本重新安装，注意脚本会重写 `.env`，需要先备份。

### 3. 为每个邮箱重新登录授权

1. 在邮箱列表点击该邮箱旁边的 **重新授权**。
2. 点击微软官方验证网址，在该页面输入面板显示的设备码，登录**同一邮箱**。
3. 按要求完成安全邮箱或其他身份验证，并同意读信授权。
4. 可以关闭面板授权弹窗，服务器会在授权码有效期内继续检查微软授权；再次点击同一个邮箱的 **重新授权** 可恢复当前任务（不会自动生成新验证码）。
5. 弹窗提供 **复制此邮箱的密码** 按钮，方便直接到微软官方页面登录。
6. 微软授权成功后，再次打开弹窗即可看到 **授权已保存**，刷新列表并点击 **检测** 或打开收件箱。
7. 一个邮箱成功后，再处理其他邮箱；不用在输入框手动粘贴新令牌。

面板会验证 Microsoft Graph 返回的登录账户邮箱与所选邮箱一致，防止覆盖其他账户的授权。
微软未返回完整令牌或邮箱身份不匹配时不会保存。

### 注意事项

- 旧卖家提供的授权已过期时，旧令牌本身不能直接续活。
- 该功能只支持已导入邮箱。关闭浏览器弹窗不会取消服务器中的授权任务；多次点击同一个邮箱会恢复已有的有效任务。
- 授权任务暂存在服务进程内存中。**重启 PM2 或 VPS 会丢失尚未完成的任务**，但已经写入数据库/文件的新授权不受影响。
- 授权码过期或失败时，可以在弹窗中选择“重新生成授权码”；已完成的任务结果暂存约 10 分钟。
- 复制密码使用浏览器剪贴板功能，一般要求 HTTPS 或 localhost。注意保护剪贴板中的敏感信息。
- 如果面板提示 `MS_OAUTH_CLIENT_ID` 未设置，需完成前面的应用注册及服务器配置。
- 更新页面前，**请关闭其他打开面板的浏览器标签**，以免旧标签把先前缓存的数据同步回来。
- 仍需按微软要求完成每个账号的安全验证。令牌可能因安全事件、撤销、账户策略等再次失效。
- 如果无法创建自有应用，请先使用 Outlook 网页版或 Thunderbird 查看邮件，不能保证在面板中实现自动重新授权。
