(function () {
  if (window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === 'function') return;
  if (!window.AndroidBridge) return;

  window.chrome = window.chrome || {};
  window.chrome.webview = {
    postMessage: function (value) {
      try { window.AndroidBridge.postMessage(JSON.stringify(value)); }
      catch (error) { if (window.console) console.error(error); }
    },
    addEventListener: function (type, callback) {
      if (type === 'message') window.__androidMessageListener = callback;
    }
  };

  window.__androidDispatch = function (json) {
    try {
      var data = typeof json === 'string' ? JSON.parse(json) : json;
      if (window.__androidMessageListener) window.__androidMessageListener({ data: data });
    } catch (error) {
      if (window.console) console.error(error);
    }
  };
})();
