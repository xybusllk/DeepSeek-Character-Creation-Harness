package com.waningoath.balance;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 未尽之誓 · 角色值评估台（Android WebView）
 *
 * 页面是离线资源；评分、i+j 天梯、MD 快速导入均在 WebView 内本地完成。
 * 只有兼容模式（LLM）通过 WOAndroid.llmRequest 走原生 HTTP，避开 CORS。
 */
public class MainActivity extends Activity {
    private static final int REQ_FILE = 1001;
    private static final int REQ_EXPORT = 1002;
    private static final int REQ_CAMERA_PERMISSION = 1003;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingCameraPermission;
    private String exportId;
    private String exportName;
    private String exportContent;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            webView = new WebView(this);
            webView.setBackgroundColor(0xFFF6F7F9);
            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(0xFFF6F7F9);
            root.addView(webView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            setContentView(root);

            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setAllowContentAccess(true);
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
            settings.setLoadWithOverviewMode(false);
            settings.setUseWideViewPort(false);
            settings.setSupportZoom(true);
            settings.setBuiltInZoomControls(true);
            settings.setDisplayZoomControls(false);
            settings.setDefaultTextEncodingName("utf-8");
            settings.setMediaPlaybackRequiresUserGesture(true);

            webView.setWebViewClient(new WebViewClient());
            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        try {
                            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                                pendingCameraPermission = request;
                                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_PERMISSION);
                            } else {
                                request.grant(request.getResources());
                            }
                        } catch (Throwable t) {
                            request.deny();
                        }
                    });
                }

                @Override
                public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                 FileChooserParams params) {
                    if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                    filePathCallback = callback;
                    String[] accept = params.getAcceptTypes();
                    boolean imageOnly = accept != null && accept.length > 0;
                    if (imageOnly) {
                        for (String type : accept) {
                            if (type == null || !type.startsWith("image/")) {
                                imageOnly = false;
                                break;
                            }
                        }
                    }
                    try {
                        if (imageOnly) {
                            // Directly open the system gallery/Photos picker for image inputs.
                            Intent gallery = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                            gallery.setType("image/*");
                            startActivityForResult(gallery, REQ_FILE);
                        } else {
                            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                            intent.addCategory(Intent.CATEGORY_OPENABLE);
                            intent.setType("*/*");
                            startActivityForResult(Intent.createChooser(intent, "选择文件"), REQ_FILE);
                        }
                        return true;
                    } catch (Throwable t) {
                        if (imageOnly) {
                            try {
                                Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                                fallback.addCategory(Intent.CATEGORY_OPENABLE);
                                fallback.setType("image/*");
                                startActivityForResult(Intent.createChooser(fallback, "选择二维码图片"), REQ_FILE);
                                return true;
                            } catch (Throwable ignored) { /* fall through */ }
                        }
                        filePathCallback = null;
                        return false;
                    }
                }
            });

            webView.addJavascriptInterface(new NativeBridge(), "WOAndroid");
            webView.loadUrl("file:///android_asset/index.html");
        } catch (Throwable t) {
            finish();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA_PERMISSION) {
            PermissionRequest request = pendingCameraPermission;
            pendingCameraPermission = null;
            if (request == null) return;
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            try {
                if (granted) request.grant(request.getResources());
                else request.deny();
            } catch (Throwable ignored) { /* page may have gone away */ }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_EXPORT) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                finishExport(false, "已取消");
                return;
            }
            Uri uri = data.getData();
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IllegalStateException("无法打开目标文件");
                out.write((exportContent == null ? "" : exportContent).getBytes("UTF-8"));
                out.flush();
                finishExport(true, exportName == null ? "已导出" : exportName);
            } catch (Throwable error) {
                finishExport(false, String.valueOf(error.getMessage()));
            }
            return;
        }
        if (requestCode != REQ_FILE || filePathCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK && data != null) {
            Uri uri = data.getData();
            if (uri != null) result = new Uri[]{uri};
        }
        filePathCallback.onReceiveValue(result);
        filePathCallback = null;
    }

    private void finishExport(boolean ok, String message) {
        String id = exportId;
        exportId = null;
        exportName = null;
        exportContent = null;
        if (webView == null || id == null) return;
        String js = "window.__WO_EXPORT_RESULT__("
                + JSONObject.quote(id) + ","
                + (ok ? "true" : "false") + ","
                + JSONObject.quote(message == null ? "" : message) + ")";
        webView.evaluateJavascript(js, null);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        try {
            if (webView != null) {
                webView.removeJavascriptInterface("WOAndroid");
                webView.destroy();
                webView = null;
            }
        } catch (Throwable ignored) {
        }
        super.onDestroy();
    }

    private class NativeBridge {
        @JavascriptInterface
        public boolean saveRoleChatState(String json) {
            try {
                File target = new File(getFilesDir(), "rolechat-state.json");
                File temp = new File(getFilesDir(), "rolechat-state.json.tmp");
                try (FileOutputStream out = new FileOutputStream(temp)) {
                    out.write((json == null ? "" : json).getBytes(StandardCharsets.UTF_8));
                    out.flush();
                }
                if (!temp.renameTo(target)) {
                    if (target.exists() && !target.delete()) return false;
                    if (!temp.renameTo(target)) return false;
                }
                return true;
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String loadRoleChatState() {
            try {
                File target = new File(getFilesDir(), "rolechat-state.json");
                if (!target.exists()) return null;
                try (FileInputStream in = new FileInputStream(target);
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
                    return out.toString(StandardCharsets.UTF_8.name());
                }
            } catch (Throwable ignored) {
                return null;
            }
        }

        @JavascriptInterface
        public boolean shareJson(String fileName, String json) {
            try {
                String safeName = (fileName == null || fileName.trim().isEmpty()) ? "character.rolechat.json" : fileName.trim();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/DCCH");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return false;
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return false;
                        out.write((json == null ? "" : json).getBytes(StandardCharsets.UTF_8));
                        out.flush();
                    }
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("application/json");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(Intent.createChooser(send, "分享角色卡")));
                    return true;
                }
                return shareText("分享角色卡", json);
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean shareText(String title, String text) {
            try {
                if (text == null || text.length() > 90000) return false;
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, title == null ? "角色卡" : title);
                send.putExtra(Intent.EXTRA_TEXT, text);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, title == null ? "分享" : title)));
                return true;
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void exportMarkdown(String id, String fileName, String content) {
            runOnUiThread(() -> {
                if (exportId != null) {
                    finishExport(false, "已有导出任务正在进行");
                    return;
                }
                exportId = id;
                exportName = fileName == null ? "角色评估.md" : fileName;
                exportContent = content == null ? "" : content;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_TITLE, exportName);
                try {
                    startActivityForResult(intent, REQ_EXPORT);
                } catch (Throwable error) {
                    finishExport(false, String.valueOf(error.getMessage()));
                }
            });
        }

        @JavascriptInterface
        public void llmRequest(String id, String url, String apiKey, String body) {
            new Thread(() -> {
                int status = 0;
                String text = "";
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(url).openConnection();
                    connection.setRequestMethod("POST");
                    connection.setConnectTimeout(20000);
                    connection.setReadTimeout(90000);
                    connection.setDoOutput(true);
                    connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    if (apiKey != null && !apiKey.isEmpty()) {
                        connection.setRequestProperty("Authorization", "Bearer " + apiKey);
                    }
                    try (OutputStream out = connection.getOutputStream()) {
                        out.write(body == null ? new byte[0] : body.getBytes("UTF-8"));
                    }
                    status = connection.getResponseCode();
                    InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                    if (input != null) {
                        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                        byte[] chunk = new byte[8192];
                        int read;
                        while ((read = input.read(chunk)) >= 0) buffer.write(chunk, 0, read);
                        input.close();
                        text = buffer.toString("UTF-8");
                    }
                } catch (Throwable error) {
                    status = -1;
                    text = String.valueOf(error.getMessage());
                } finally {
                    if (connection != null) connection.disconnect();
                }
                final int finalStatus = status;
                final String finalText = text;
                runOnUiThread(() -> {
                    if (webView == null) return;
                    String js = "window.__WO_LLM_RESULT__("
                            + JSONObject.quote(id) + ","
                            + finalStatus + ","
                            + JSONObject.quote(finalText) + ")";
                    webView.evaluateJavascript(js, null);
                });
            }).start();
        }
    }
}
