/*
 * Browser bridge for the embedded RoleChat UI.
 *
 * RoleChat was written for a WebView2 native bridge. Inside the harness it is
 * served from the same local origin, so this shim maps its small bridge surface
 * to localStorage, the harness API, and browser file pickers.
 */
(function () {
  'use strict'

  const STATE_KEY = 'dsch.rolechat.state.v1'
  const KEY_PREFIX = 'dsch.rolechat.key.'
  const KEY_MODE = 'dsch.rolechat.keyMode'
  const PARENT = window.parent && window.parent !== window
  let listener = null
  let parentSeq = 0
  const parentPending = new Map()

  function dispatch(message) {
    if (typeof listener === 'function') listener({ data: message })
  }

  function reply(id, ok, data, error) {
    dispatch({ id, ok, data: data || {}, error: error || '' })
  }

  function delta(id, data) {
    dispatch({ id, event: 'delta', data })
  }

  function storageGet(key) {
    try { return localStorage.getItem(key) || '' } catch { return '' }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); return true } catch { return false }
  }
  function storageRemove(key) {
    try { localStorage.removeItem(key); return true } catch { return false }
  }

  function keyMode() {
    return storageGet(KEY_MODE) === 'separate' ? 'separate' : 'shared'
  }

  function localKey(provider) {
    return keyMode() === 'shared'
      ? storageGet('balance.llm.apiKey')
      : storageGet(KEY_PREFIX + String(provider || 'deepseek'))
  }

  function parentRequest(kind, payload = {}, timeout = 5000) {
    if (!PARENT) return Promise.resolve(null)
    const requestId = 'p' + (++parentSeq) + '-' + Date.now()
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        parentPending.delete(requestId)
        resolve(null)
      }, timeout)
      parentPending.set(requestId, { resolve, timer })
      window.parent.postMessage({ type: `dsch:rolechat:${kind}`, requestId, ...payload }, '*')
    })
  }

  async function currentConfig(provider = 'deepseek') {
    if (PARENT) {
      const config = await parentRequest('get-config', { provider })
      if (config) return {
        ...config,
        mode: config.mode === 'separate' ? 'separate' : 'shared',
        apiKey: String(config.apiKey || ''),
      }
    }
    return { mode: keyMode(), apiKey: localKey(provider) }
  }

  window.addEventListener('message', event => {
    const data = event.data
    if (!data || typeof data !== 'object') return
    if (!['dsch:rolechat:config', 'dsch:rolechat:saved', 'dsch:rolechat:state-loaded', 'dsch:rolechat:state-saved'].includes(data.type)) return
    const pending = parentPending.get(data.requestId)
    if (!pending) return
    parentPending.delete(data.requestId)
    clearTimeout(pending.timer)
    pending.resolve(data)
  })

  function pickFile(accept, asDataUrl) {
    return new Promise(resolve => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = accept || ''
      input.style.position = 'fixed'
      input.style.left = '-9999px'
      document.body.appendChild(input)
      input.addEventListener('change', () => {
        const file = input.files && input.files[0]
        input.remove()
        if (!file) { resolve({ cancelled: true }); return }
        const reader = new FileReader()
        reader.onload = () => resolve({
          cancelled: false,
          name: file.name,
          size: file.size,
          dataUrl: asDataUrl ? String(reader.result || '') : '',
          content: asDataUrl ? '' : String(reader.result || ''),
          url: asDataUrl ? String(reader.result || '') : '',
        })
        reader.onerror = () => resolve({ cancelled: true })
        if (asDataUrl) reader.readAsDataURL(file)
        else reader.readAsText(file)
      }, { once: true })
      input.click()
    })
  }

  async function proxyChat(id, payload) {
    const config = await currentConfig(String(payload.provider || 'deepseek'))
    const key = String(config.apiKey || '')
    if (!key) {
      reply(id, false, {}, '尚未配置 API Key，请先在设置中保存')
      return
    }
    const stream = payload.stream === true
    let response
    try {
      const requestFetch = PARENT && typeof window.parent.fetch === 'function'
        ? window.parent.fetch.bind(window.parent)
        : fetch
      response = await requestFetch('/api/rolechat/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...payload, apiKey: key, stream }),
      })
    } catch (error) {
      reply(id, false, {}, '网络错误：' + (error.message || error))
      return
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      let message = `HTTP ${response.status}`
      try { message = JSON.parse(detail).error || message } catch { if (detail) message = detail.slice(0, 400) }
      reply(id, false, {}, message)
      return
    }
    if (!stream) {
      try { reply(id, true, await response.json()) } catch (error) { reply(id, false, {}, String(error?.message || error)) }
      return
    }
    const reader = response.body && response.body.getReader ? response.body.getReader() : null
    if (!reader) { reply(id, false, {}, '浏览器不支持流式读取'); return }
    const decoder = new TextDecoder()
    let buffer = ''
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        buffer = buffer.replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary >= 0) {
          const block = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          for (const line of block.split(/\r?\n/)) {
            if (!line.startsWith('data:')) continue
            const raw = line.slice(5).trim()
            if (!raw) continue
            let event
            try { event = JSON.parse(raw) } catch { continue }
            if (event.type === 'delta') delta(id, { reasoning: event.reasoning || '', content: event.content || '' })
            else if (event.type === 'error') { reply(id, false, {}, event.error || '流式请求失败'); return }
            else if (event.type === 'done') reply(id, true, event)
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
    } catch (error) {
      reply(id, false, {}, '流式读取失败：' + (error.message || error))
    }
  }

  function postMessage(value) {
    const message = value && typeof value === 'object' ? value : {}
    const id = message.id || ('r-' + Date.now())
    const type = message.type || ''
    const payload = message.payload || {}
    try {
      if (type === 'loadState') {
        if (PARENT) {
          parentRequest('load-state').then(result => {
            reply(id, true, { json: result?.json || null })
          })
        } else {
          reply(id, true, { json: storageGet(STATE_KEY) || null })
        }
      } else if (type === 'saveState') {
        const json = String(payload.json || '')
        if (PARENT) {
          parentRequest('save-state', { json }).then(result => {
            reply(id, Boolean(result?.ok), {}, result?.ok ? '' : (result?.error || '角色对话存档失败'))
          })
        } else {
          const ok = storageSet(STATE_KEY, json)
          reply(id, ok, {}, ok ? '' : 'localStorage 容量不足，存档失败')
        }
      } else if (type === 'globalConfig') {
        currentConfig(String(payload.provider || 'deepseek')).then(config => {
          reply(id, true, config)
        })
      } else if (type === 'hasKey') {
        currentConfig(String(payload.provider || 'deepseek')).then(config => {
          reply(id, true, { hasKey: Boolean(config.apiKey) })
        })
      } else if (type === 'saveKey') {
        const provider = String(payload.provider || 'deepseek')
        const key = String(payload.key || '')
        if (PARENT) {
          parentRequest('set-key', { provider, key }).then(result => {
            reply(id, Boolean(result?.ok), {}, result?.error || '')
          })
        } else {
          const ok = keyMode() === 'shared'
            ? storageSet('balance.llm.apiKey', key)
            : storageSet(KEY_PREFIX + provider, key)
          reply(id, ok, {}, ok ? '' : 'localStorage 容量不足')
        }
      } else if (type === 'clearKey') {
        const provider = String(payload.provider || 'deepseek')
        if (PARENT) {
          parentRequest('clear-key', { provider }).then(result => {
            reply(id, Boolean(result?.ok), {}, result?.error || '')
          })
        } else {
          if (keyMode() === 'shared') storageRemove('balance.llm.apiKey')
          else storageRemove(KEY_PREFIX + provider)
          reply(id, true)
        }
      } else if (type === 'chat') {
        proxyChat(id, payload)
      } else if (type === 'pickImage') {
        pickFile('image/*', true).then(result => reply(id, true, result))
      } else if (type === 'pickMusic') {
        pickFile('audio/*', true).then(result => reply(id, true, result))
      } else if (type === 'saveTextFile') {
        const blob = new Blob([String(payload.content || '')], { type: payload.mime || 'text/plain' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = String(payload.suggestedName || 'rolechat.txt')
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        reply(id, true, { cancelled: false, path: a.download })
      } else if (type === 'openTextFile') {
        pickFile(payload.mime || '.json', false).then(result => reply(id, true, result))
      } else if (type === 'openExternal') {
        window.open(String(payload.url || ''), '_blank', 'noopener,noreferrer')
        reply(id, true)
      } else {
        reply(id, false, {}, '未实现的 bridge 请求：' + type)
      }
    } catch (error) {
      reply(id, false, {}, String(error?.message || error))
    }
  }

  window.chrome = window.chrome || {}
  window.chrome.webview = {
    postMessage,
    addEventListener(type, callback) {
      if (type === 'message') listener = callback
    },
  }
})();
