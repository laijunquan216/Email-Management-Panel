const Router = require('koa-router');
const apiRoutes = require('./api');
const authRoutes = require('./auth');
const accountRoutes = require('./accounts');
const oauthRecovery = require('../services/oauthRecovery');
const { webUiAuthRequiredMiddleware } = require('../middlewares/auth.middleware');

const router = new Router();

router.get('/', async (ctx) => {
  ctx.body = {
    message: `Welcome to ${process.env.API_NAME || 'MS_OAuth2API_Next'}`,
  };
});

router.use(authRoutes.routes(), authRoutes.allowedMethods());

router.use('/api', webUiAuthRequiredMiddleware, apiRoutes.routes(), apiRoutes.allowedMethods());
router.use('/api', webUiAuthRequiredMiddleware, accountRoutes.routes(), accountRoutes.allowedMethods());

router.post('/api/oauth/start', webUiAuthRequiredMiddleware, async (ctx) => {
  try {
    ctx.body = { code: '200', data: await oauthRecovery.start(ctx.request.body?.email) };
  } catch (err) {
    ctx.status = 400;
    ctx.body = { code: '400', message: err.message };
  }
});

router.post('/api/oauth/active', webUiAuthRequiredMiddleware, async (ctx) => {
  ctx.body = { code: '200', data: await oauthRecovery.active(ctx.request.body?.email) };
});

router.post('/api/oauth/status', webUiAuthRequiredMiddleware, async (ctx) => {
  ctx.body = { code: '200', data: await oauthRecovery.status(ctx.request.body?.session_id) };
});

module.exports = router;
