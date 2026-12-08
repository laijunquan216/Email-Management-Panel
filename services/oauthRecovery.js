'use strict';

const crypto = require('crypto');
const accountService = require('./accounts');

const AUTH_BASE = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const GRAPH_ME = 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,otherMails';
const SCOPES = 'offline_access User.Read Mail.Read';
const sessions = new Map();
const MAX_SESSIONS = 20;
const FINISHED_SESSION_MS = 10 * 60 * 1000;

function clientId() {
  const value = String(process.env.MS_OAUTH_CLIENT_ID || '').trim();
  if (!/^[a-f0-9-]{36}$/i.test(value)) {
    throw new Error('请先在服务器环境变量中配置有效的 MS_OAUTH_CLIENT_ID');
  }
  if (!process.env.WEBUI_PASSWORD) {
    throw new Error('请先配置 WEBUI_PASSWORD，禁止无密码开放重新授权功能');
  }
  return value;
}

function cleanExpired() {
  const now = Date.now();
  for (const [id, job] of sessions) {
    if (job.expiresAt <= now && job.state === 'pending' && !job.accessToken) {
      job.state = 'expired';
      job.message = '授权码已过期，请重新开始';
      job.finishedAt = now;
      if (job.timer) clearTimeout(job.timer);
      job.timer = null;
      job.deviceCode = null;
    }
    if (job.state !== 'pending' && job.finishedAt && now - job.finishedAt >= FINISHED_SESSION_MS) {
      sessions.delete(id);
    }
  }
}

function publicJob(id, job) {
  return {
    session_id: id,
    email: job.email,
    status: job.state,
    message: job.message,
    user_code: job.userCode || '',
    verification_uri: job.verificationUri || '',
    expires_at: job.expiresAt
  };
}

function finish(job, state, message) {
  job.state = state;
  job.message = message;
  job.finishedAt = Date.now();
  job.deviceCode = null;
  job.accessToken = null;
  job.refreshToken = null;
  if (job.timer) clearTimeout(job.timer);
  job.timer = null;
}

function schedulePoll(id, delayMs) {
  const job = sessions.get(id);
  if (!job || job.state !== 'pending') return;
  if (job.timer) clearTimeout(job.timer);
  job.timer = setTimeout(() => {
    job.timer = null;
    pollJob(id).catch(() => {
      if (job.state === 'pending') {
        job.message = '网络请求失败，将自动重试';
        schedulePoll(id, job.intervalMs);
      }
    });
  }, Math.max(1000, delayMs));
  job.timer.unref?.();
}

async function active(email) {
  const mailbox = String(email || '').trim();
  cleanExpired();
  const accounts = await accountService.listAccounts();
  if (!accounts.some(a => a.email === mailbox)) return null;
  for (const [id, job] of sessions) {
    if (job.email === mailbox) return publicJob(id, job);
  }
  return null;
}

async function oauthPost(endpoint, params) {
  const response = await fetch(AUTH_BASE + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20000)
  });
  const json = await response.json().catch(() => ({}));
  return { ok: response.ok, data: json };
}

function oauthError(payload) {
  const code = String(payload?.error || 'unknown_error');
  if (code === 'authorization_pending') return '等待用户完成微软验证';
  if (code === 'authorization_declined') return '用户拒绝了授权';
  if (code === 'expired_token') return '微软授权码已过期，请重新开始';
  if (code === 'bad_verification_code') return '授权码错误，请重新开始';
  if (code === 'invalid_client' || code === 'unauthorized_client') return '微软应用尚未正确启用公共客户端/设备码流程';
  if (code === 'invalid_scope') return '微软应用缺少需要的 Graph 委托权限';
  if (code === 'interaction_required') return '需要在微软页面完成额外的安全验证';
  return '微软授权失败：' + code;
}

async function start(email) {
  const appId = clientId();
  const mailbox = String(email || '').trim();
  if (!mailbox || mailbox.length > 254) throw new Error('邮箱地址无效');
  const accounts = await accountService.listAccounts();
  if (!accounts.some((a) => a.email === mailbox)) throw new Error('邮箱不在当前管理列表中');
  cleanExpired();
  const existing = await active(mailbox);
  if (existing?.status === 'pending') return existing;
  if (existing) sessions.delete(existing.session_id);
  if (sessions.size >= MAX_SESSIONS) throw new Error('同时进行的授权过多，请先完成已有授权');

  const result = await oauthPost('/devicecode', { client_id: appId, scope: SCOPES });
  if (!result.ok || !result.data.device_code || !result.data.user_code) {
    throw new Error(oauthError(result.data));
  }
  const d = result.data;
  const id = crypto.randomBytes(24).toString('hex');
  const intervalMs = Math.max(5000, Number(d.interval || 5) * 1000);
  sessions.set(id, {
    email: mailbox,
    appId,
    deviceCode: d.device_code,
    userCode: d.user_code,
    verificationUri: d.verification_uri || 'https://microsoft.com/devicelogin',
    timer: null,
    finishedAt: null,
    accessToken: null,
    expiresAt: Date.now() + Math.min(Number(d.expires_in || 900), 900) * 1000,
    intervalMs,
    nextPoll: 0,
    busy: false,
    state: 'pending',
    message: '等待用户完成微软验证'
  });
  schedulePoll(id, intervalMs);
  return { ...publicJob(id, sessions.get(id)), expires_in: Math.min(Number(d.expires_in || 900), 900), interval: intervalMs / 1000 };
}

async function pollJob(id) {
  const job = sessions.get(String(id || ''));
  if (!job || job.state !== 'pending' || job.busy) return;
  if (Date.now() >= job.expiresAt && !job.accessToken) {
    finish(job, 'expired', '授权码已过期，请重新开始');
    return;
  }
  job.busy = true;
  try {
    if (!job.accessToken) {
      const result = await oauthPost('/token', {
        client_id: job.appId,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: job.deviceCode
      });
      if (!result.ok) {
        if (result.data.error === 'authorization_pending') {
          schedulePoll(id, job.intervalMs);
          return;
        }
        if (result.data.error === 'slow_down') {
          job.intervalMs += 5000;
          schedulePoll(id, job.intervalMs);
          return;
        }
        finish(job, 'error', oauthError(result.data));
        return;
      }
      const token = result.data;
      if (!token.access_token || !token.refresh_token) {
        finish(job, 'error', '微软未返回完整的访问令牌及刷新令牌');
        return;
      }
      // A device code is single use. Hold credentials in memory while verifying
      // identity, and never request the same device code again after success.
      job.accessToken = token.access_token;
      job.refreshToken = token.refresh_token;
      job.deviceCode = null;
    }

    const meRes = await fetch(GRAPH_ME, {
      headers: { Authorization: 'Bearer ' + job.accessToken },
      signal: AbortSignal.timeout(20000)
    });
    if (!meRes.ok) {
      if (meRes.status === 401 || meRes.status === 403) {
        finish(job, 'error', '无法通过 Microsoft Graph 验证登录邮箱，请检查应用权限');
      } else {
        job.message = '正在重试验证账户身份';
        schedulePoll(id, job.intervalMs);
      }
      return;
    }
    const me = await meRes.json();
    const candidates = [me.mail, me.userPrincipalName, ...(Array.isArray(me.otherMails) ? me.otherMails : [])]
      .filter(Boolean).map(x => String(x).toLowerCase());
    if (!candidates.includes(job.email.toLowerCase())) {
      finish(job, 'error', '登录的微软账号与面板所选邮箱不一致，未覆盖原令牌');
      return;
    }
    const updated = await accountService.saveOAuthCredentials(job.email, job.appId, job.refreshToken);
    if (!updated) {
      finish(job, 'error', '邮箱记录不存在，未保存授权');
      return;
    }
    finish(job, 'success', '授权已保存，请在面板点击检测确认收信');
  } catch (_error) {
    if (job.state === 'pending') {
      job.message = '检查授权时发生网络或服务器错误，正在自动重试';
      schedulePoll(id, job.intervalMs);
    }
  } finally {
    job.busy = false;
  }
}

async function status(id) {
  cleanExpired();
  const job = sessions.get(String(id || ''));
  if (!job) return { status: 'expired', message: '会话不存在或已过期，请重新开始' };
  return publicJob(id, job);
}

module.exports = { start, status, active };
