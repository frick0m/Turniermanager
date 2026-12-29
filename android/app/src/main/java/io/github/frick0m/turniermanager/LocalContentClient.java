package io.github.frick0m.turniermanager;

import android.content.ContentResolver;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * Liefert Musik und eigene Dateien unter dem Ursprung der App aus, wie app://local/music
 * und app://local/user-files auf dem Desktop. Nur so darf Web Audio sie verarbeiten (Ducking).
 * Gelesen wird ausschließlich, was MusicFolder bzw. UserFiles zu einer ID kennen.
 */
final class LocalContentClient extends BridgeWebViewClient {

    private static final String MUSIC_PREFIX = "/_music/";
    private static final String USER_FILES_PREFIX = "/_user-files/";

    private final Uri origin;
    private final ContentResolver resolver;
    private final MusicFolder music;
    private final UserFiles userFiles;

    LocalContentClient(Bridge bridge, MusicFolder music, UserFiles userFiles) {
        super(bridge);
        this.origin = Uri.parse(bridge.getLocalUrl());
        this.resolver = bridge.getContext().getContentResolver();
        this.music = music;
        this.userFiles = userFiles;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getPath();
        if (path != null && origin.getScheme().equals(url.getScheme()) && origin.getAuthority().equals(url.getAuthority())) {
            if (path.startsWith(MUSIC_PREFIX)) {
                String id = path.substring(MUSIC_PREFIX.length());
                return respond(request, id, music.find(id));
            }
            if (path.startsWith(USER_FILES_PREFIX)) {
                String id = path.substring(USER_FILES_PREFIX.length());
                File file = userFiles.find(id);
                return respond(request, id, file == null ? null : Uri.fromFile(file));
            }
        }
        return super.shouldInterceptRequest(view, request);
    }

    private WebResourceResponse respond(WebResourceRequest request, String name, Uri source) {
        if (source == null) return empty(404, "Not Found", Collections.emptyMap());
        AssetFileDescriptor file = null;
        try {
            file = resolver.openAssetFileDescriptor(source, "r");
            if (file == null) return empty(404, "Not Found", Collections.emptyMap());
            return respond(file.createInputStream(), file.getLength(), MediaTypes.typeOf(name), rangeOf(request));
        } catch (IOException | RuntimeException e) {
            close(file);
            return empty(404, "Not Found", Collections.emptyMap());
        }
    }

    /** Die WebView überspringt bei einem Teilbereich den Anfang selbst, deshalb beginnt der Strom immer bei 0. */
    private static WebResourceResponse respond(InputStream in, long size, String type, String rangeHeader) throws IOException {
        Map<String, String> headers = new HashMap<>();
        if (size < 0) return new WebResourceResponse(type, null, 200, "OK", headers, in);
        headers.put("Accept-Ranges", "bytes");
        if (rangeHeader == null) {
            headers.put("Content-Length", String.valueOf(size));
            return new WebResourceResponse(type, null, 200, "OK", headers, in);
        }
        ByteRange range = ByteRange.parse(rangeHeader, size);
        if (range == null) {
            in.close();
            return empty(416, "Range Not Satisfiable", Collections.singletonMap("Content-Range", "bytes */" + size));
        }
        headers.put("Content-Length", String.valueOf(range.end - range.start + 1));
        headers.put("Content-Range", "bytes " + range.start + "-" + range.end + "/" + size);
        return new WebResourceResponse(type, null, 206, "Partial Content", headers, new LimitedInputStream(in, range.end + 1));
    }

    private static String rangeOf(WebResourceRequest request) {
        for (Map.Entry<String, String> header : request.getRequestHeaders().entrySet()) {
            if ("range".equalsIgnoreCase(header.getKey())) return header.getValue();
        }
        return null;
    }

    private static WebResourceResponse empty(int code, String reason, Map<String, String> headers) {
        return new WebResourceResponse("text/plain", "utf-8", code, reason, headers, new ByteArrayInputStream(new byte[0]));
    }

    private static void close(AssetFileDescriptor file) {
        if (file == null) return;
        try {
            file.close();
        } catch (IOException e) {
            // nichts mehr zu tun
        }
    }
}
