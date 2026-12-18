/* The tab keeps the derived key for 30 minutes of portfolio navigation. */
(function (global) {
  var KEY = "tingyu-projects-key-v2";
  var TTL_MS = 30 * 60 * 1000;

  function read() {
    try {
      var data = JSON.parse(sessionStorage.getItem(KEY));
      if (data && typeof data.key === "string" && data.expiresAt > Date.now()) return data;
    } catch (error) {}
    clear();
    return null;
  }

  function clear() {
    try { sessionStorage.removeItem(KEY); } catch (error) {}
  }

  function save(key) {
    sessionStorage.setItem(KEY, JSON.stringify({ key: key, expiresAt: Date.now() + TTL_MS }));
  }

  function bytes(base64) {
    return Uint8Array.from(atob(base64), function (char) { return char.charCodeAt(0); });
  }

  async function decrypt(key, payload) {
    var data = bytes(payload);
    var cryptoKey = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
    var plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, cryptoKey, data.slice(12));
    return new TextDecoder().decode(plaintext);
  }

  async function unlock(passcode) {
    var config = global.TingyuProjectsCrypto;
    if (!config || !global.crypto || !crypto.subtle) throw new Error("Secure preview required.");
    var password = await crypto.subtle.importKey("raw", new TextEncoder().encode(passcode.trim().toUpperCase()), "PBKDF2", false, ["deriveBits"]);
    var key = new Uint8Array(await crypto.subtle.deriveBits({
      name: "PBKDF2", salt: bytes(config.salt), iterations: config.iterations, hash: "SHA-256"
    }, password, 256));
    try {
      if (await decrypt(key, config.proof) !== "portfolio-access") return false;
    } catch (error) {
      if (error.name === "OperationError") return false;
      throw error;
    }
    save(btoa(String.fromCharCode.apply(null, key)));
    return true;
  }

  function localPreview() {
    if (location.protocol !== "file:") return null;
    var path = location.pathname;
    var source;
    if (path.endsWith("/work.html")) {
      source = ".private-cases/preview/work.js";
    } else if (path.endsWith("/projects/ai-conversation-data-visualization.html")) {
      source = "../.private-cases/preview/ai-conversation-data-visualization.js";
    } else if (path.endsWith("/projects/end-to-end-product-workflow.html")) {
      source = "../.private-cases/preview/end-to-end-product-workflow.js";
    } else if (path.endsWith("/projects/healthcare-fintech-branding.html") ||
               path.endsWith("/projects/design-system.html")) {
      source = "../.private-cases/preview/healthcare-fintech-branding.js";
    } else {
      return null;
    }

    return new Promise(function (resolve) {
      var script = document.createElement("script");
      script.src = source;
      script.onload = function () {
        var html = global.TingyuLocalCasePreview;
        delete global.TingyuLocalCasePreview;
        script.remove();
        resolve(typeof html === "string" ? html : null);
      };
      script.onerror = function () {
        script.remove();
        resolve(null);
      };
      document.head.appendChild(script);
    });
  }

  async function reveal() {
    var session = read();
    var content = document.getElementById("projects-content");
    var payload = document.getElementById("project-payload");
    if (!session || !content || !payload) return false;
    try {
      var html = await decrypt(bytes(session.key), payload.textContent.trim());
      if (read()) html = await localPreview() ?? html;
      if (!read()) return false;
      content.innerHTML = html;
      var title = content.querySelector(".case-title");
      if (title) document.title = title.textContent + " · Tingyu Su";
      content.hidden = false;
      var loading = document.getElementById("projects-loading");
      if (loading) loading.hidden = true;
      return true;
    } catch (error) {
      clear();
      return false;
    }
  }

  global.TingyuProjectsAuth = {
    isAllowed: function () { return read() !== null; },
    unlock: unlock,
    reveal: reveal
  };

  document.addEventListener("DOMContentLoaded", function () {
    var session = read();
    if (session) {
      try { save(session.key); } catch (error) {}
    }
  });
  global.addEventListener("pageshow", function () {
    if (document.getElementById("project-payload") === null &&
        document.getElementById("projects-content") && !read()) location.reload();
  });
})(window);
