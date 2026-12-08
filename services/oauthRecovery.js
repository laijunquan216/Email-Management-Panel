'use strict';

const crypto = require('crypto');
const accountService = require('./accounts');

const AUTH_BASE = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const GRAPH_ME = 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,otherMails';
const SCOPES = 'offline_access User.Read Mail.Read';
const sessions = new Map();
const MAX_SESSIONS = 20;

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
  for (const [id, job] of sessions) {
    if (job.expiresAt <= Date.now()) sessions.delete(id);
  }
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
  for (const [id, job] of sessions) {
    if (job.email === mailbox) sessions.delete(id);
  }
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
    expiresAt: Date.now() + Math.min(Number(d.expires_in || 900), 900) * 1000,
    intervalMs,
    nextPoll: 0,
    busy: false,
    state: 'pending',
    message: '等待用户完成微软验证'
  });
  return {
    session_id: id,
    user_code: d.user_code,
    verification_uri: d.verification_uri || 'https://microsoft.com/devicelogin',
    expires_in: Math.min(Number(d.expires_in || 900), 900),
    interval: intervalMs / 1000
  };
}

async function status(id) {
  const job = sessions.get(String(id || ''));
  if (!job) return { status: 'expired', message: '会话不存在或已过期，请重新开始' };
  if (job.expiresAt <= Date.now()) {
    sessions.delete(id);
    return { status: 'expired', message: '授权码过期，请重新开始' };
  }
  if (job.state !== 'pending') return { status: job.state, message: job.message };
  if (job.busy || Date.now() < job.nextPoll) {
    return { status: 'pending', message: job.message };
  }
  job.busy = true;
  job.nextPoll = Date.now() + job.intervalMs;
  try {
    const result = await oauthPost('/token', {
      client_id: job.appId,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: job.deviceCode
    });
    if (!result.ok) {
      if (result.data.error === 'authorization_pending') return { status: 'pending', message: job.message };
      if (result.data.error === 'slow_down') {
        job.intervalMs += 5000;
        job.nextPoll = Date.now() + job.intervalMs;
        return { status: 'pending', message: '等待微软允许下一次检查' };
      }
      job.state = 'error';
      job.message = oauthError(result.data);
      return { status: 'error', message: job.message };
    }
    const token = result.data;
    if (!token.access_token || !token.refresh_token) {
      job.state = 'error';
      job.message = '微软未返回完整的访问令牌及刷新令牌';
      return { status: 'error', message: job.message };
    }
    const meRes = await fetch(GRAPH_ME, {
      headers: { Authorization: 'Bearer ' + token.access_token },
      signal: AbortSignal.timeout(20000)
    });
    if (!meRes.ok) {
      job.state = 'error';
      job.message = '无法通过 Microsoft Graph 验证登录邮箱，请检查应用权限';
      return { status: 'error', message: job.message };
    }
    const me = await meRes.json();
    const candidates = [me.mail, me.userPrincipalName, ...(Array.isArray(me.otherMails) ? me.otherMails : [])]
      .filter(Boolean).map(x => String(x).toLowerCase());
    if (!candidates.includes(job.email.toLowerCase())) {
      job.state = 'error';
      job.message = '登录的微软账号与面板所选邮箱不一致，未覆盖原令牌';
      return { status: 'error', message: job.message };
    }
    const updated = await accountService.saveOAuthCredentials(job.email, job.appId, token.refresh_token);
    if (!updated) {
      job.state = 'error';
      job.message = '邮箱记录不存在，未保存授权';
      return { status: 'error', message: job.message };
    }
    job.state = 'success';
    job.message = '授权已保存，请刷新页面并检测收信';
    job.deviceCode = null;
    return { status: 'success', message: job.message };
  } catch (error) {
    // Transient errors must not consume a one-time Microsoft authorization.
    job.message = '检查授权时发生网络或服务器错误，请重试';
    return { status: 'pending', message: job.message };
  } finally {
    job.busy = false;
  }
}

module.exports = { start, status };
