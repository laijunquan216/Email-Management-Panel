<template>
  <div class="email-page">
    <el-card shadow="never" class="toolbar-card">
      <el-form :model="toolForm" ref="formRef" :inline="true">
        <el-form-item label="分隔符：" label-width="70px">
          <el-input v-model="toolForm.splitSymbol" />
        </el-form-item>
        <el-form-item>
          <el-upload
            ref="upload"
            :limit="1"
            :show-file-list="false"
            :on-exceed="handleExceed"
            :auto-upload="false"
            :on-change="handleFileChange"
            accept=".txt,.csv"
            class="custom-upload"
          >
            <template #trigger>
              <el-button type="primary">
                <el-icon><FilesIcon /></el-icon>
                {{ fileName || '选择文件' }}
              </el-button>
            </template>
          </el-upload>
        </el-form-item>
        <el-form-item><el-button type="success" @click="handleAdd">导入邮箱</el-button></el-form-item>
        <el-form-item><el-button type="success" @click="dialogCopyVisible = true">粘贴导入</el-button></el-form-item>
        <el-form-item>
          <el-dropdown split-button type="warning" @command="handleExportCommand" @click="handleExportAll">
            导出
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="batch">导出选中邮箱</el-dropdown-item>
                <el-dropdown-item command="all">导出全部邮箱</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </el-form-item>
        <el-form-item>
          <el-dropdown split-button type="primary" @command="handleBackupCommand" @click="exportBackup">
            备份
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="export">导出备份</el-dropdown-item>
                <el-dropdown-item command="restore">恢复备份</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="moveSelectedMailbox">
            {{ isImportantView ? '移回全部邮箱' : '移入重要邮箱' }}
          </el-button>
        </el-form-item>
        <el-form-item>
          <el-dropdown split-button type="danger" @command="handleDeleteCommand" @click="handleBatchDelete">
            删除
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="batch">删除选中邮箱</el-dropdown-item>
                <el-dropdown-item command="all">删除全部邮箱</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </el-form-item>
      </el-form>
    </el-card>
    <input ref="backupInput" type="file" accept=".json,application/json" class="backup-input" @change="handleBackupFileChange" />

    <el-card shadow="never" class="table-card">
      <el-table
        ref="multipleTableRef"
        :height="calcTableHeight"
        stripe
        :data="tableMailList"
        row-key="email"
        size="large"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="36" />
        <el-table-column type="index" label="#" width="38" />
        <el-table-column label="邮箱" width="240" show-overflow-tooltip>
          <template #default="scope">
            <el-button class="copyable-cell" link @click="copyToClipboard(scope.row.email, '邮箱')">{{ scope.row.email }}</el-button>
          </template>
        </el-table-column>
        <el-table-column label="邮箱密码" width="120" show-overflow-tooltip>
          <template #default="scope">
            <el-button class="copyable-cell password-cell" link @click="copyToClipboard(scope.row.password, '邮箱密码')">{{ scope.row.password }}</el-button>
          </template>
        </el-table-column>

        <el-table-column label="备注" width="300">
          <template #default="scope">
            <el-input
              v-model="scope.row.note"
              class="note-input"
              type="textarea"
              :rows="2"
              :autosize="{ minRows: 2, maxRows: 4 }"
              placeholder="填写备注"
              @change="saveList"
              clearable
            />
          </template>
        </el-table-column>

        <el-table-column label="令牌状态" width="100">
          <template #default="scope">
            <el-tag :type="statusTagType(scope.row.tokenStatus)">{{ scope.row.tokenStatus || '未检测' }}</el-tag>
            <el-button link type="primary" @click="checkToken(scope.row)">检测</el-button>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="410" header-align="right">
          <template #default="scope">
            <div class="op-btns">
              <el-button size="small" type="primary" @click="handleEdit(scope.row, scope.$index)">编辑</el-button>
              <el-button size="small" type="warning" @click="startReauth(scope.row)">重新授权</el-button>
              <el-button size="small" type="success" @click="handleInbox(scope.row)">收件箱</el-button>
              <el-button size="small" type="success" @click="handleTrash(scope.row)">垃圾箱</el-button>
              <el-button size="small" type="danger" @click="handleDelete(scope.row, scope.$index)">删除</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination" ref="tablePaginationRef">
        <el-pagination
          background
          v-model:current-page="tablePagination.currentPage"
          v-model:page-size="tablePagination.pageSize"
          :page-sizes="[5, 10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          :total="tableTotal"
          @size-change="handleTableSizeChange"
          @current-change="handleTableCurrentChange"
        />
      </div>
    </el-card>

    <el-dialog v-model="dialogCopyVisible" title="粘贴导入" width="800">
      <el-text type="warning">请粘贴邮箱地址（每行一条）</el-text>
      <el-input v-model="copyTextarea" style="margin-top: 12px" :rows="20" type="textarea" placeholder="请粘贴邮箱地址" />
      <template #footer>
        <el-button @click="dialogCopyVisible = false">取消</el-button>
        <el-button type="primary" @click="handlePasteAdd">导入</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="dialogEditVisible" title="编辑" width="800">
      <el-form :model="editForm" label-width="120px">
        <el-form-item label="邮箱"><el-input v-model="editForm.email" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="editForm.password" type="password" /></el-form-item>
        <el-form-item label="客户端ID"><el-input v-model="editForm.client_id" /></el-form-item>
        <el-form-item label="刷新令牌"><el-input v-model="editForm.refresh_token" type="textarea" :rows="6" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="editForm.note" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogEditVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reauthDialogVisible" title="重新授权 Outlook 邮箱" width="560" @closed="closeReauth">
      <p>正在恢复：<strong>{{ reauthEmail }}</strong></p>
      <p>请在微软官方页面登录这个邮箱，并按照提示完成安全验证。</p>
      <el-button type="info" plain @click="copyReauthPassword">复制此邮箱的密码</el-button>
      <p><el-text type="info">关闭此弹窗后服务器仍会继续处理授权，重新点击“重新授权”可查看进度，不必重新登录。</el-text></p>
      <template v-if="reauthVerificationUri && reauthState === 'pending'">
        <p>微软提供的验证码：</p>
        <el-input :model-value="reauthUserCode" readonly />
        <p><a :href="reauthVerificationUri" target="_blank" rel="noopener noreferrer">打开微软官方验证页面</a></p>
      </template>
      <p>{{ reauthMessage }}</p>
      <template #footer>
        <el-button v-if="reauthState === 'error' || reauthState === 'expired' || reauthState === 'success'" type="primary" @click="createNewReauth">重新生成授权码</el-button>
        <el-button @click="reauthDialogVisible = false">关闭（后台继续）</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="dialogEmailVisible" :title="postTitle" width="1000">
      <el-button type="primary" @click="handleReceive" :loading="postLoading">收取新邮件</el-button>
      <el-button type="danger" @click="handleClear">清空</el-button>
      <el-table :data="postList" height="calc(100vh - 350px)">
        <el-table-column prop="send" label="发件人" show-overflow-tooltip />
        <el-table-column prop="subject" label="主题" show-overflow-tooltip />
        <el-table-column prop="text" label="文本" show-overflow-tooltip />
        <el-table-column prop="date" label="日期" show-overflow-tooltip />
        <el-table-column label="操作" width="120">
          <template #default="scope">
            <el-button size="small" type="primary" @click="viewPost(scope.row)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog v-model="dialogPostVisible" title="邮件内容" width="800">
      <div v-html="dialogEmailContent" style="height: calc(100vh - 400px); overflow: auto" />
    </el-dialog>
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { genFileId, ElMessage, ElMessageBox } from 'element-plus'
import { Plus as FilesIcon } from '@element-plus/icons-vue'
import { useRoute } from 'vue-router'
import type { UploadInstance, UploadProps, UploadRawFile, TableInstance, FormInstance } from 'element-plus'

interface Email {
  email: string
  password: string
  client_id: string
  refresh_token: string
  note: string
  tokenStatus: string
  tokenRevision?: string
  isImportant?: boolean
}

interface Post {
  send: string
  subject: string
  text: string
  html: string
  date: string
}


const reauthDialogVisible = ref(false)
const reauthEmail = ref('')
const reauthMessage = ref('')
const reauthUserCode = ref('')
const reauthVerificationUri = ref('')
const reauthState = ref('pending')
const reauthPassword = ref('')
const route = useRoute()
let reauthSessionId = ''
let reauthTimer: number | undefined

const closeReauth = () => {
  window.clearTimeout(reauthTimer)
  reauthSessionId = ''
  reauthUserCode.value = ''
  reauthVerificationUri.value = ''
  reauthPassword.value = ''
}

const copyReauthPassword = async () => {
  if (!reauthPassword.value) {
    ElMessage.warning('此邮箱没有保存密码')
    return
  }
  try {
    await navigator.clipboard.writeText(reauthPassword.value)
    ElMessage.success('邮箱密码已复制')
  } catch (_error) {
    ElMessage.error('无法复制，请使用 HTTPS 打开面板或在编辑页面查看密码')
  }
}

const copyToClipboard = async (value: string, label: string) => {
  if (!value) {
    ElMessage.warning(label + '为空，无法复制')
    return
  }
  try {
    await navigator.clipboard.writeText(value)
  } catch (_error) {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }
  ElMessage.success(label + '已复制')
}

const oauthApi = async (path: string, body: object) => {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.code !== '200') throw new Error(data.message || '请求失败')
  return data.data
}

const applyReauthSession = (result: any) => {
  reauthSessionId = result.session_id || ''
  reauthUserCode.value = result.user_code || ''
  reauthVerificationUri.value = result.verification_uri || ''
  reauthState.value = result.status || 'pending'
  reauthMessage.value = result.message || ''
}

const pollReauth = async () => {
  const id = reauthSessionId
  if (!reauthDialogVisible.value || !id || reauthState.value !== 'pending') return
  try {
    const result = await oauthApi('/api/oauth/status', { session_id: id })
    if (!reauthDialogVisible.value || reauthSessionId !== id) return
    applyReauthSession(result)
    if (result.status === 'success') {
      window.clearTimeout(syncTimer)
      await fetchServerList()
      ElMessage.success('微软授权已保存，请点击检测确认收信')
      return
    }
    if (result.status !== 'pending') return
  } catch (_error) {
    reauthMessage.value = '暂时无法获取授权状态，稍后自动重试'
  }
  if (reauthSessionId === id && reauthDialogVisible.value) {
    reauthTimer = window.setTimeout(pollReauth, 6000)
  }
}

const createNewReauth = async () => {
  if (!reauthEmail.value) return
  window.clearTimeout(reauthTimer)
  reauthSessionId = ''
  reauthMessage.value = '正在向微软申请授权码...'
  reauthState.value = 'pending'
  try {
    const mailbox = reauthEmail.value
    const result = await oauthApi('/api/oauth/start', { email: mailbox })
    if (!reauthDialogVisible.value || reauthEmail.value !== mailbox) return
    applyReauthSession(result)
    reauthMessage.value = '请在微软页面输入验证码、登录并完成验证；关闭窗口不影响后台处理'
    reauthTimer = window.setTimeout(pollReauth, 5000)
  } catch (error) {
    reauthState.value = 'error'
    reauthMessage.value = error instanceof Error ? error.message : '无法开始授权'
  }
}

const startReauth = async (row: Email) => {
  closeReauth()
  reauthEmail.value = row.email
  reauthPassword.value = row.password
  reauthMessage.value = '正在查询已有授权任务...'
  reauthState.value = 'pending'
  reauthDialogVisible.value = true
  try {
    const existing = await oauthApi('/api/oauth/active', { email: row.email })
    if (!reauthDialogVisible.value || reauthEmail.value !== row.email) return
    if (!existing) {
      await createNewReauth()
      return
    }
    applyReauthSession(existing)
    if (existing.status === 'success') {
      window.clearTimeout(syncTimer)
      await fetchServerList()
      return
    }
    if (existing.status === 'pending') {
      reauthTimer = window.setTimeout(pollReauth, 2000)
    }
  } catch (error) {
    reauthState.value = 'error'
    reauthMessage.value = error instanceof Error ? error.message : '查询授权任务失败'
  }
}

const upload = ref<UploadInstance>()
const formRef = ref<FormInstance>()
const multipleTableRef = ref<TableInstance>()
const tablePaginationRef = ref<HTMLDivElement>()
const emailList = ref<string[]>([])
const fileName = ref('')
const toolForm = ref({ splitSymbol: '----' })
const multipleSelection = ref<Email[]>([])
const dialogCopyVisible = ref(false)
const copyTextarea = ref('')
const backupInput = ref<HTMLInputElement>()

const LOCAL_FALLBACK_KEY = 'localMailList'

const mailList = ref<Email[]>(JSON.parse(localStorage.getItem(LOCAL_FALLBACK_KEY) || '[]'))
mailList.value = mailList.value.map((item) => ({ ...item, note: item.note || '', tokenStatus: item.tokenStatus || '未检测', isImportant: Boolean(item.isImportant) }))

let syncTimer: number | undefined

const fetchServerList = async () => {
  try {
    const response = await fetch('/api/accounts', { credentials: 'include' })
    const data = await response.json()
    if (response.ok && data.code === '200' && Array.isArray(data.data)) {
      mailList.value = data.data.map((item: Email) => ({ ...item, note: item.note || '', tokenStatus: item.tokenStatus || '未检测', isImportant: Boolean(item.isImportant) }))
      tablePagination.value.total = mailList.value.length
      localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(mailList.value))
      return
    }
    throw new Error('invalid response')
  } catch (_error) {
    mailList.value = mailList.value.map((item) => ({ ...item, note: item.note || '', tokenStatus: item.tokenStatus || '未检测', isImportant: Boolean(item.isImportant) }))
    tablePagination.value.total = mailList.value.length
    if (mailList.value.length) ElMessage.warning('服务器数据读取失败，已使用浏览器本地缓存数据')
  }
}

const syncServerList = async () => {
  try {
    const response = await fetch('/api/accounts/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ list: mailList.value }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.code !== '200') {
      throw new Error('sync failed')
    }
  } catch (_error) {
    ElMessage.error('同步到服务器失败，已保留浏览器本地缓存')
  }
}

const saveList = () => {
  localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(mailList.value))
  window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    syncServerList()
  }, 300)
}

const tablePagination = ref({ currentPage: 1, pageSize: 20, total: mailList.value.length })
const isImportantView = computed(() => route.name === 'important')
const visibleMailList = computed(() => isImportantView.value
  ? mailList.value.filter((item) => item.isImportant)
  : mailList.value.filter((item) => !item.isImportant))
const tableTotal = computed(() => visibleMailList.value.length)
const tableMailList = computed(() => {
  const start = (tablePagination.value.currentPage - 1) * tablePagination.value.pageSize
  return visibleMailList.value.slice(start, start + tablePagination.value.pageSize)
})

const handleSelectionChange = (val: Email[]) => {
  multipleSelection.value = val
}

const moveSelectedMailbox = () => {
  if (!multipleSelection.value.length) {
    return ElMessage.warning('请先勾选要迁移的邮箱')
  }
  const movingToImportant = !isImportantView.value
  multipleSelection.value.forEach((item) => {
    item.isImportant = movingToImportant
  })
  saveList()
  multipleTableRef.value?.clearSelection()
  tablePagination.value.currentPage = 1
  ElMessage.success(movingToImportant ? '已移入重要邮箱' : '已移回全部邮箱')
}

const handleExceed: UploadProps['onExceed'] = (files) => {
  upload.value?.clearFiles()
  const file = files[0] as UploadRawFile
  file.uid = genFileId()
  upload.value?.handleStart(file)
}

const handleFileChange: UploadProps['onChange'] = (_file, fileList = []) => {
  const rawFile = fileList[0]?.raw as UploadRawFile | undefined
  if (!rawFile) return
  fileName.value = rawFile.name
  parseFileContent(rawFile)
}

const parseFileContent = (file: UploadRawFile) => {
  const reader = new FileReader()
  reader.onload = (e) => {
    const content = e.target?.result as string
    emailList.value = content.split('\n').map((item) => item.trim()).filter(Boolean)
  }
  reader.readAsText(file)
}

const parseLine = (line: string): Email => {
  const [email = '', password = '', client_id = '', refresh_token = '', note = ''] = line.split(toolForm.value.splitSymbol)
  return { email, password, client_id, refresh_token, note, tokenStatus: '未检测', isImportant: false }
}

const handleAdd = () => {
  if (!emailList.value.length) {
    ElMessage.warning('请先导入邮箱数据')
    return
  }

  mailList.value = mailList.value.concat(emailList.value.map(parseLine).filter((item) => item.email))
  tablePagination.value.total = mailList.value.length
  saveList()
  emailList.value = []
  copyTextarea.value = ''
  dialogCopyVisible.value = false
  fileName.value = ''
  upload.value?.clearFiles()
  ElMessage.success(`导入成功，共 ${mailList.value.length} 条`)
}

const handlePasteAdd = () => {
  emailList.value = copyTextarea.value.split('\n').map((item) => item.trim()).filter(Boolean)
  handleAdd()
}

const exportList = (list: Email[], filename: string) => {
  const exportContent = list
    .map((item) => [item.email, item.password, item.client_id, item.refresh_token, item.note || ''].join(toolForm.value.splitSymbol))
    .join('\n')
  const blob = new Blob([exportContent], { type: 'text/plain' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

const handleBatchExport = () => {
  if (!multipleSelection.value.length) return ElMessage.warning('请选择要导出的邮箱')
  exportList(multipleSelection.value, 'selected_mails.txt')
}

const handleExportAll = () => {
  if (!mailList.value.length) return ElMessage.warning('暂无邮箱数据')
  exportList(mailList.value, 'all_mails.txt')
}

const handleExportCommand = (command: string) => {
  if (command === 'batch') handleBatchExport()
  if (command === 'all') handleExportAll()
}

const BACKUP_SCHEMA_VERSION = 1
const EMERGENCY_BACKUP_KEY = 'emailPanelEmergencyBackup'

const createEmergencyBackup = () => {
  localStorage.setItem(EMERGENCY_BACKUP_KEY, JSON.stringify({
    version: BACKUP_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    accounts: mailList.value,
  }))
}

const downloadJson = (payload: object, filename: string) => {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

const exportBackup = () => {
  if (!mailList.value.length) return ElMessage.warning('暂无邮箱数据，无法导出备份')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  downloadJson({
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    source: 'Email-Management-Panel',
    accounts: mailList.value,
  }, `email-panel-backup-${stamp}.json`)
  ElMessage.success('完整备份已导出，请妥善保管')
}

const handleBackupCommand = (command: string) => {
  if (command === 'export') exportBackup()
  if (command === 'restore') openBackupPicker()
}

const normalizeBackupAccount = (item: any): Email | null => {
  if (!item || typeof item.email !== 'string' || !item.email.trim()) return null
  return {
    email: item.email,
    password: String(item.password || ''),
    client_id: String(item.client_id || ''),
    refresh_token: String(item.refresh_token || ''),
    note: String(item.note || ''),
    tokenStatus: String(item.tokenStatus || '未检测'),
    tokenRevision: item.tokenRevision,
    isImportant: Boolean(item.isImportant),
  }
}

const openBackupPicker = () => backupInput.value?.click()

const applyBackupAccounts = async (accounts: Email[], source: string) => {
  if (!accounts.length) {
    ElMessage.warning('备份中没有可恢复的邮箱数据')
    return
  }
  try {
    await ElMessageBox.confirm(`将使用${source}替换当前全部邮箱数据，共 ${accounts.length} 条。是否继续？`, '恢复备份确认', {
      confirmButtonText: '恢复',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch (_error) {
    return
  }
  createEmergencyBackup()
  mailList.value = accounts
  tablePagination.value.currentPage = 1
  tablePagination.value.total = accounts.length
  multipleTableRef.value?.clearSelection()
  saveList()
  ElMessage.success(`已恢复 ${accounts.length} 条邮箱数据`)
}

const handleBackupFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const payload = JSON.parse(await file.text())
    if (!Array.isArray(payload?.accounts)) throw new Error('备份文件格式不正确')
    const accounts = payload.accounts.map(normalizeBackupAccount).filter((item: Email | null): item is Email => Boolean(item))
    await applyBackupAccounts(accounts, '备份文件')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '备份文件读取失败')
  } finally {
    input.value = ''
  }
}

const handleBatchDelete = () => {
  if (!multipleSelection.value.length) return ElMessage.warning('请选择要删除的邮箱')
  createEmergencyBackup()
  mailList.value = mailList.value.filter((item) => !multipleSelection.value.includes(item))
  tablePagination.value.total = mailList.value.length
  multipleTableRef.value?.clearSelection()
  saveList()
}

const handleDeleteAll = () => {
  createEmergencyBackup()
  mailList.value = []
  tablePagination.value.total = 0
  saveList()
  multipleTableRef.value?.clearSelection()
}

const handleDeleteCommand = (command: string) => {
  if (command === 'batch') handleBatchDelete()
  if (command === 'all') handleDeleteAll()
}

const dialogEditVisible = ref(false)
const editForm = ref<Email>({ email: '', password: '', client_id: '', refresh_token: '', note: '', tokenStatus: '未检测', isImportant: false })
const editIndex = ref(-1)

const handleEdit = (row: Email, index: number) => {
  editIndex.value = mailList.value.findIndex((item) => item.email === row.email)
  editForm.value = JSON.parse(JSON.stringify(row))
  dialogEditVisible.value = true
}

const handleSave = () => {
  if (editIndex.value < 0) return
  mailList.value[editIndex.value] = editForm.value
  saveList()
  dialogEditVisible.value = false
  ElMessage.success('保存成功')
}

const handleDelete = (_row: Email, index: number) => {
  createEmergencyBackup()
  const realIndex = mailList.value.findIndex((item) => item.email === _row.email)
  if (realIndex < 0) return
  mailList.value.splice(realIndex, 1)
  tablePagination.value.total = mailList.value.length
  saveList()
}

const statusTagType = (status: string) => {
  if (status === '正常') return 'success'
  if (status === '异常') return 'danger'
  if (status === '检测中') return 'warning'
  return 'info'
}

const checkToken = async (row: Email) => {
  if (!row.client_id || !row.refresh_token) {
    row.tokenStatus = '异常'
    saveList()
    ElMessage.error('缺少 client_id 或 refresh_token，无法检测')
    return
  }

  row.tokenStatus = '检测中'
  saveList()
  try {
    const response = await fetch('/api/mail_new', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        email: row.email,
        client_id: row.client_id,
        refresh_token: row.refresh_token,
        mailbox: 'INBOX',
      }),
    })
    const data = await response.json()
    row.tokenStatus = response.ok && data.code == 200 ? '正常' : '异常'
  } catch (_error) {
    row.tokenStatus = '异常'
  }
  saveList()
}

const handleTableSizeChange = (val: number) => (tablePagination.value.pageSize = val)
const handleTableCurrentChange = (val: number) => (tablePagination.value.currentPage = val)

const formHeight = ref(0)
const tablePaginationHeight = ref(0)
const calcTableHeight = computed(
  () => `calc(100vh - ${formHeight.value}px - ${tablePaginationHeight.value}px - 120px)`
)

let formResizeObserver: ResizeObserver | null = null
let paginationResizeObserver: ResizeObserver | null = null

onMounted(async () => {
  await fetchServerList()
  nextTick(() => {
    formHeight.value = formRef.value?.$el?.offsetHeight || 0
    tablePaginationHeight.value = tablePaginationRef.value?.offsetHeight || 0
    if (formRef.value?.$el) {
      formResizeObserver = new ResizeObserver((entries) => {
        const first = entries[0]
        if (first) formHeight.value = first.contentRect.height
      })
      formResizeObserver.observe(formRef.value.$el)
    }
    if (tablePaginationRef.value) {
      paginationResizeObserver = new ResizeObserver((entries) => {
        const first = entries[0]
        if (first) tablePaginationHeight.value = first.contentRect.height
      })
      paginationResizeObserver.observe(tablePaginationRef.value)
    }
  })
})

onBeforeUnmount(() => {
  window.clearTimeout(syncTimer)
  closeReauth()
  formResizeObserver?.disconnect()
  paginationResizeObserver?.disconnect()
})

const dialogEmailVisible = ref(false)
const postList = ref<Post[]>([])
const postTitle = ref('')
const postLoading = ref(false)
const boxType = ref('INBOX')
const nowPost = ref<Email>({ email: '', password: '', client_id: '', refresh_token: '', note: '', tokenStatus: '未检测', isImportant: false })

const getPosts = async (email: string, password: string, client_id: string, refresh_token: string, mailbox: string) => {
  postLoading.value = true
  try {
    const response = await fetch('/api/mail_all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password, client_id, refresh_token, mailbox }),
    })
    const data = await response.json()
    if (data.code == 200) {
      postList.value = data.data
      localStorage.setItem(nowPost.value.email + boxType.value, JSON.stringify(postList.value))
      ElMessage.success('收取成功')
    } else {
      ElMessage.error(data.message || '收取失败')
    }
  } catch (_error) {
    ElMessage.error('收取失败')
  }
  postLoading.value = false
}

const handlePost = (row: Email) => {
  nowPost.value = row
  postList.value = JSON.parse(localStorage.getItem(row.email + boxType.value) || '[]')
  getPosts(row.email, row.password, row.client_id, row.refresh_token, boxType.value)
  dialogEmailVisible.value = true
}

const handleInbox = (row: Email) => {
  boxType.value = 'INBOX'
  postTitle.value = `${row.email} 的收件箱`
  handlePost(row)
}

const handleTrash = (row: Email) => {
  boxType.value = 'Junk'
  postTitle.value = `${row.email} 的垃圾箱`
  handlePost(row)
}

const handleReceive = () => {
  const { email, password, client_id, refresh_token } = nowPost.value
  getPosts(email, password, client_id, refresh_token, boxType.value)
}

const clearPosts = (email: string, password: string, client_id: string, refresh_token: string, mailbox: string) => {
  fetch('/api/process-mailbox', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password, client_id, refresh_token, mailbox }),
  })
}

const handleClear = () => {
  ElMessageBox.confirm(`确认清空邮箱 ${nowPost.value.email} 的所有邮件吗？`, '清空确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => {
      postList.value = []
      localStorage.setItem(nowPost.value.email + boxType.value, JSON.stringify(postList.value))
      clearPosts(nowPost.value.email, nowPost.value.password, nowPost.value.client_id, nowPost.value.refresh_token, boxType.value)
      ElMessage.success('邮箱正在清空中... 请稍后查看')
    })
    .catch(() => undefined)
}

const dialogPostVisible = ref(false)
const dialogEmailContent = ref('')
const viewPost = (post: Post) => {
  dialogPostVisible.value = true
  dialogEmailContent.value = post.html
}
</script>

<style scoped>
.email-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.toolbar-card,
.table-card {
  border: none;
  border-radius: 16px;
}

.toolbar-card :deep(.el-form) {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
}

.toolbar-card :deep(.el-form-item) {
  margin-right: 0;
}

.toolbar-card :deep(.el-input) {
  width: 120px;
}

.table-card :deep(.el-card__body) {
  padding: 14px 16px;
}

.backup-input {
  display: none;
}

.custom-upload :deep(.el-upload__tip),
.custom-upload :deep(.el-upload__list) {
  display: none;
}

.pagination {
  margin-top: 16px;
  display: flex;
  justify-content: center;
}

.copyable-cell {
  max-width: 100%;
  padding: 0;
  color: #344563;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.password-cell {
  color: #6f7f95;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.note-input {
  width: 100%;
}

.note-input :deep(.el-textarea__inner) {
  min-height: 54px !important;
  line-height: 1.45;
  padding: 8px 10px;
  resize: vertical;
}

.op-btns {
  display: flex;
  flex-wrap: nowrap;
  gap: 4px;
  justify-content: flex-end;
}

.op-btns :deep(.el-button) {
  margin-left: 0;
  padding: 6px 8px;
}

</style>
