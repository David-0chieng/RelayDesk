/*!
 * RelayDesk website chat.
 *
 *   <script src="https://YOUR-RELAYDESK-DOMAIN/widget.js" data-relaydesk="WIDGET_KEY" defer></script>
 *
 * Optional: window.RelayDeskSettings = { user: { name, email }, hideLauncher: true } before the tag.
 * Signed-in users (identity verification): user: { id, name, email, hash }, where hash is
 * HMAC-SHA256(id) with the inbox's identity key, worked out on your server.
 * API: RelayDesk.open(), .close(), .toggle(), .identify({ id, name, email, hash }),
 *      .on("open" | "close" | "unread", fn), .shutdown() (on sign-out), .boot(settings) (after shutdown;
 *      with no user, the chat starts as a guest)
 * Docs: /docs/chat/javascript-api on your RelayDesk domain.
 */
;(function () {
  "use strict"

  if (window.RelayDesk && window.RelayDesk.loaded) return

  var script = document.currentScript || document.querySelector("script[data-relaydesk]")
  var settings = window.RelayDeskSettings || {}
  var token = (script && script.getAttribute("data-relaydesk")) || settings.token
  if (!script || !token) {
    console.warn('RelayDesk: add data-relaydesk="<widget key>" to the widget script tag.')
    return
  }

  var origin = new URL(script.src, window.location.href).origin
  var storageKey = "relaydesk:" + token
  var memory = {}
  var listeners = {}
  var state = { open: false, openWhenReady: false, ready: false, unread: 0, identity: cleanIdentity(settings.user), preview: null }
  var els = {}
  var savedOverflow = null

  function read() {
    try {
      return JSON.parse(window.localStorage.getItem(storageKey) || "{}") || {}
    } catch {
      return memory
    }
  }

  function write(patch) {
    var next = Object.assign({}, read(), patch)
    memory = next
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {}
  }

  function cleanIdentity(user) {
    if (!user || typeof user !== "object") return null
    var result = {}
    if (typeof user.name === "string" && user.name.trim()) result.name = user.name.trim().slice(0, 80)
    if (typeof user.email === "string" && user.email.trim()) result.email = user.email.trim().slice(0, 200)
    var id = typeof user.id === "number" ? String(user.id) : user.id
    if (typeof id === "string" && id.trim() && typeof user.hash === "string" && user.hash.trim()) {
      result.id = id.trim().slice(0, 120)
      result.hash = user.hash.trim().slice(0, 128)
    }
    return result.name || result.email || result.id ? result : null
  }

  function emit(name, detail) {
    ;(listeners[name] || []).slice().forEach(function (fn) {
      try {
        fn(detail)
      } catch (error) {
        console.error(error)
      }
    })
  }

  function pageInfo() {
    return { url: window.location.href, title: document.title, referrer: document.referrer }
  }

  function textOn(hex) {
    var match = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim())
    if (!match) return "#ffffff"
    var value = parseInt(match[1], 16)
    function channel(shift) {
      var c = ((value >> shift) & 255) / 255
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    }
    var luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
    return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.06 ? "#ffffff" : "#18181b"
  }

  function initials(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean)
    if (!parts.length) return "?"
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
  }

  var CSS = [
    ":host{all:initial}",
    ":host([hidden]){display:none!important}",
    "*{box-sizing:border-box}",
    ".launcher{position:fixed;bottom:20px;right:20px;width:56px;height:56px;border-radius:50%;border:0;padding:0;margin:0;cursor:pointer;display:flex;align-items:center;justify-content:center;background:var(--rd-color);color:var(--rd-text);box-shadow:0 4px 14px rgba(0,0,0,.18),0 1px 3px rgba(0,0,0,.12);z-index:2147483000;transition:transform .18s ease,box-shadow .18s ease;-webkit-tap-highlight-color:transparent}",
    ".launcher:hover{transform:scale(1.06);box-shadow:0 6px 20px rgba(0,0,0,.22),0 1px 3px rgba(0,0,0,.12)}",
    ".launcher:focus-visible{outline:3px solid var(--rd-color);outline-offset:3px}",
    ".launcher svg{position:absolute;width:28px;height:28px;transition:transform .2s ease,opacity .2s ease}",
    ".icon-close{opacity:0;transform:rotate(-90deg) scale(.5)}",
    ".open .icon-chat{opacity:0;transform:rotate(90deg) scale(.5)}",
    ".open .icon-close{opacity:1;transform:none}",
    ".badge{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#e5484d;color:#fff;font:600 11px/20px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;display:none}",
    ".badge.show{display:block}",
    ".frame{position:fixed;bottom:88px;right:20px;width:380px;height:min(680px,calc(100% - 108px));border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 16px 48px rgba(0,0,0,.18),0 2px 8px rgba(0,0,0,.08);z-index:2147483001;opacity:0;transform:translateY(12px) scale(.98);transform-origin:bottom right;pointer-events:none;visibility:hidden;transition:opacity .2s ease,transform .2s ease,visibility 0s linear .2s}",
    ".open .frame{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .2s ease,transform .2s ease,visibility 0s}",
    ".frame iframe{width:100%;height:100%;border:0;display:block;color-scheme:light}",
    ".preview{position:fixed;bottom:88px;right:20px;width:300px;max-width:calc(100vw - 40px);border:0;margin:0;background:#fff;color:#18181b;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.16),0 1px 3px rgba(0,0,0,.08);padding:12px 36px 12px 12px;font:14px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;text-align:left;cursor:pointer;z-index:2147483000;display:none;gap:10px;align-items:flex-start}",
    ".preview.show{display:flex;animation:rd-in .25s ease}",
    ".preview-avatar{flex:none;width:32px;height:32px;border-radius:50%;object-fit:cover;background:#e4e4e7;color:#3f3f46;font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:center}",
    ".preview-name{display:block;font-size:12px;color:#71717a;margin-bottom:2px}",
    ".preview-body{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}",
    ".preview-close{position:absolute;top:6px;right:6px;width:26px;height:26px;border:0;border-radius:50%;background:transparent;color:#a1a1aa;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}",
    ".preview-close:hover{background:#f4f4f5;color:#52525b}",
    ".left .launcher{right:auto;left:20px}",
    ".left .frame{right:auto;left:20px;transform-origin:bottom left}",
    ".left .preview{right:auto;left:20px}",
    ".left .badge{right:auto;left:-4px}",
    ".no-launcher .launcher,.no-launcher .preview{display:none!important}",
    ".no-launcher .frame{bottom:20px;height:min(680px,calc(100% - 40px))}",
    "@keyframes rd-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
    "@media (max-width:520px){.frame{top:0;left:0!important;right:0!important;bottom:0!important;width:100%;height:100%!important;border-radius:0;transform:translateY(24px)}.open .launcher{display:none}}",
    "@media (prefers-reduced-motion:reduce){.launcher,.launcher svg,.frame,.preview{transition:none!important;animation:none!important}}",
  ].join("")

  var CHAT_ICON =
    '<svg class="icon-chat" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.48 3 2 6.94 2 11.8c0 2.47 1.17 4.7 3.05 6.3-.17 1.27-.77 2.5-1.72 3.47-.24.25-.06.66.29.65 2.05-.05 3.83-.8 5.06-1.66 1.05.27 2.15.4 3.32.4 5.52 0 10-3.94 10-8.8S17.52 3 12 3Z"/></svg>'
  var CLOSE_ICON =
    '<svg class="icon-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  var X_ICON =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'

  function build(config) {
    var mount = document.createElement("div")
    mount.id = "relaydesk-chat"
    var shadow = mount.attachShadow ? mount.attachShadow({ mode: "open" }) : mount
    // A constructed stylesheet works under a Content-Security-Policy without 'unsafe-inline';
    // older browsers get a <style> carrying the script tag's nonce, if it has one.
    var sheet = null
    try {
      if (shadow !== mount && "adoptedStyleSheets" in shadow) {
        sheet = new CSSStyleSheet()
        sheet.replaceSync(CSS)
        shadow.adoptedStyleSheets = [sheet]
      }
    } catch {
      sheet = null
    }
    if (!sheet) {
      var style = document.createElement("style")
      if (script.nonce) style.nonce = script.nonce
      style.textContent = CSS
      shadow.appendChild(style)
    }

    var root = document.createElement("div")
    root.className = "root" + (config.position === "left" ? " left" : "") + (settings.hideLauncher ? " no-launcher" : "")
    root.style.setProperty("--rd-color", config.color)
    root.style.setProperty("--rd-text", textOn(config.color))
    shadow.appendChild(root)

    var frame = document.createElement("div")
    frame.className = "frame"
    frame.setAttribute("role", "dialog")
    frame.setAttribute("aria-label", config.title || "Chat")
    root.appendChild(frame)

    var preview = document.createElement("div")
    preview.className = "preview"
    preview.setAttribute("role", "button")
    preview.setAttribute("tabindex", "0")
    root.appendChild(preview)

    var launcher = document.createElement("button")
    launcher.type = "button"
    launcher.className = "launcher"
    launcher.setAttribute("aria-label", "Open chat")
    launcher.setAttribute("aria-expanded", "false")
    launcher.innerHTML = CHAT_ICON + CLOSE_ICON + '<span class="badge" aria-hidden="true"></span>'
    root.appendChild(launcher)

    launcher.addEventListener("click", toggle)
    // Start loading the chat as soon as someone shows interest, so it opens instantly.
    launcher.addEventListener("pointerenter", ensureFrame, { once: true })
    launcher.addEventListener("focus", ensureFrame, { once: true })
    preview.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest(".preview-close")) return
      open()
    })
    preview.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        open()
      }
    })
    els = { mount: mount, root: root, frame: frame, preview: preview, launcher: launcher, badge: launcher.querySelector(".badge") }
    document.body.appendChild(mount)
  }

  function ensureFrame() {
    if (els.iframe || !els.frame) return
    var iframe = document.createElement("iframe")
    iframe.src = origin + "/widget/" + encodeURIComponent(token)
    iframe.title = "Chat"
    iframe.setAttribute("allow", "clipboard-write")
    els.frame.appendChild(iframe)
    els.iframe = iframe
  }

  function post(message) {
    if (els.iframe && els.iframe.contentWindow) els.iframe.contentWindow.postMessage(message, origin)
  }

  function isPhone() {
    return window.matchMedia && window.matchMedia("(max-width: 520px)").matches
  }

  function open() {
    if (!els.root) {
      // Called before the chat finished loading, e.g. from your own button: open once it's ready.
      state.openWhenReady = true
      return
    }
    ensureFrame()
    if (state.open) return
    state.open = true
    els.root.classList.add("open")
    els.launcher.setAttribute("aria-label", "Close chat")
    els.launcher.setAttribute("aria-expanded", "true")
    hidePreview()
    if (isPhone()) {
      savedOverflow = document.documentElement.style.overflow
      document.documentElement.style.overflow = "hidden"
    }
    if (state.ready) post({ type: "relaydesk:visibility", open: true, page: pageInfo() })
    setTimeout(function () {
      if (state.open && els.iframe) els.iframe.focus()
    }, 50)
    emit("open")
  }

  function close() {
    state.openWhenReady = false
    if (!els.root || !state.open) return
    state.open = false
    els.root.classList.remove("open")
    els.launcher.setAttribute("aria-label", "Open chat")
    els.launcher.setAttribute("aria-expanded", "false")
    if (savedOverflow !== null) {
      document.documentElement.style.overflow = savedOverflow
      savedOverflow = null
    }
    if (state.ready) post({ type: "relaydesk:visibility", open: false })
    if (els.iframe && document.activeElement === els.mount) els.launcher.focus()
    emit("close")
  }

  function toggle() {
    if (state.open || state.openWhenReady) close()
    else open()
  }

  function setUnread(count) {
    state.unread = count
    els.badge.textContent = count > 9 ? "9+" : String(count)
    els.badge.classList.toggle("show", count > 0 && !state.open)
    els.launcher.setAttribute("aria-label", state.open ? "Close chat" : count ? "Open chat, " + count + " unread" : "Open chat")
    emit("unread", count)
  }

  function hidePreview() {
    els.preview.classList.remove("show")
  }

  function showPreview(preview) {
    if (!preview || state.open || settings.hideLauncher || read().dismissedPreview === preview.id) return hidePreview()
    var el = els.preview
    el.textContent = ""
    var avatar
    if (preview.avatarUrl) {
      avatar = document.createElement("img")
      avatar.src = new URL(preview.avatarUrl, origin).href
      avatar.alt = ""
    } else {
      avatar = document.createElement("span")
      avatar.textContent = initials(preview.name)
    }
    avatar.className = "preview-avatar"
    var text = document.createElement("span")
    var name = document.createElement("span")
    name.className = "preview-name"
    name.textContent = preview.name
    var body = document.createElement("span")
    body.className = "preview-body"
    body.textContent = preview.body
    text.appendChild(name)
    text.appendChild(body)
    var dismiss = document.createElement("button")
    dismiss.type = "button"
    dismiss.className = "preview-close"
    dismiss.setAttribute("aria-label", "Dismiss")
    dismiss.innerHTML = X_ICON
    dismiss.addEventListener("click", function () {
      write({ dismissedPreview: preview.id })
      hidePreview()
    })
    el.appendChild(avatar)
    el.appendChild(text)
    el.appendChild(dismiss)
    el.setAttribute("aria-label", "New message from " + preview.name + ": " + preview.body)
    el.classList.add("show")
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && state.open) close()
  })

  window.addEventListener("message", function (event) {
    if (event.origin !== origin || !els.iframe || event.source !== els.iframe.contentWindow) return
    var data = event.data
    if (!data || typeof data.type !== "string") return
    switch (data.type) {
      case "relaydesk:ready":
        state.ready = true
        post({
          type: "relaydesk:init",
          visitorToken: read().visitor || null,
          open: state.open,
          page: pageInfo(),
          identity: state.identity,
        })
        break
      case "relaydesk:visitor":
        if (typeof data.visitorToken === "string") write({ visitor: data.visitorToken, active: Boolean(data.active) })
        break
      case "relaydesk:unread":
        setUnread(Number(data.count) || 0)
        showPreview(data.preview)
        break
      case "relaydesk:close":
        close()
        break
      case "relaydesk:warn":
        if (typeof data.message === "string") console.warn("RelayDesk: " + data.message)
        break
    }
  })

  function start() {
    fetch(origin + "/api/widget/" + encodeURIComponent(token) + "/config")
      .then(function (response) {
        if (!response.ok) throw new Error("status " + response.status)
        return response.json()
      })
      .then(function (config) {
        build(config)
        // Returning visitors with a conversation load the chat right away to get new replies.
        if (read().active) ensureFrame()
        if (state.openWhenReady) {
          state.openWhenReady = false
          open()
        }
        window.dispatchEvent(new CustomEvent("relaydesk:ready"))
      })
      .catch(function (error) {
        var why = /status 404/.test(error.message)
          ? "Check the widget key, and that its inbox is turned on."
          : /status \d+/.test(error.message)
            ? "RelayDesk answered with an error; try again in a moment."
            : "Check that " + origin + " can be reached from this page, and that your Content-Security-Policy allows it."
        console.warn("RelayDesk: the chat widget couldn't load (" + error.message + "). " + why)
      })
  }

  window.RelayDesk = {
    loaded: true,
    open: open,
    close: close,
    toggle: toggle,
    identify: function (user) {
      state.identity = cleanIdentity(user)
      if (state.ready && state.identity) post({ type: "relaydesk:identify", identity: state.identity })
    },
    on: function (name, fn) {
      ;(listeners[name] = listeners[name] || []).push(fn)
    },
    off: function (name, fn) {
      listeners[name] = (listeners[name] || []).filter(function (item) {
        return item !== fn
      })
    },
    /** Forget this visitor, e.g. when someone signs out of your site. */
    shutdown: function () {
      // Closing first gives the page its scrolling back on phones and tells "close" listeners.
      close()
      try {
        window.localStorage.removeItem(storageKey)
      } catch {}
      memory = {}
      if (els.mount) els.mount.remove()
      els = {}
      state.ready = false
      state.open = false
      state.openWhenReady = false
      state.identity = null
      // The person who signed out shouldn't come back with the next boot().
      settings = Object.assign({}, settings, { user: null })
      if (state.unread) {
        state.unread = 0
        emit("unread", 0)
      }
    },
    /** Start the chat again after shutdown(), e.g. for the next person to sign in. */
    boot: function (next) {
      if (els.mount) return
      if (next && typeof next === "object") settings = Object.assign({}, settings, next)
      state.identity = cleanIdentity(settings.user)
      start()
    },
  }

  if (document.body) start()
  else document.addEventListener("DOMContentLoaded", start)
})()
