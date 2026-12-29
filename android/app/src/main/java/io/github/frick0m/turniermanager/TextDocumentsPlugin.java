package io.github.frick0m.turniermanager;

import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/**
 * Textdateien über die Systemdialoge öffnen und speichern (Pläne, Playlists, Protokoll).
 * Zugriff nur auf die eine Datei, die der Benutzer wählt; keine Berechtigung nötig.
 */
@CapacitorPlugin(name = "TextDocuments")
public class TextDocumentsPlugin extends FilePlugin {

    private static final long MAX_TEXT_BYTES = 2 * 1024 * 1024;

    @PluginMethod
    public void openText(PluginCall call) {
        // Kein Typfilter: Ältere Android-Versionen kennen weder JSON noch M3U.
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        startActivityForResult(call, intent, "textChosen");
    }

    @ActivityCallback
    private void textChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = Documents.chosen(result);
        runInBackground(call, () -> {
            if (uri == null) return status("cancelled");
            byte[] bytes = Documents.readAll(getContext().getContentResolver(), uri, MAX_TEXT_BYTES);
            return status("ok")
                .put("fileName", Documents.displayName(getContext().getContentResolver(), uri))
                .put("content", decode(bytes));
        });
    }

    @PluginMethod
    public void saveText(PluginCall call) {
        if (call.getString("content") == null) {
            call.reject("Inhalt fehlt", "INVALID_ARGUMENT");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mimeType", "text/plain"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("fileName", "Turniermanager.txt"));
        startActivityForResult(call, intent, "targetChosen");
    }

    @ActivityCallback
    private void targetChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = Documents.chosen(result);
        runInBackground(call, () -> {
            if (uri == null) return status("cancelled");
            // „wt“ kürzt eine vorhandene längere Datei.
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException("Datei nicht beschreibbar");
                out.write(call.getString("content").getBytes(StandardCharsets.UTF_8));
            }
            return status("ok");
        });
    }

    /** UTF-8 (ein BOM entfällt), sonst Windows-1252 wie electron/musicFolder.js (ältere M3U-Dateien). */
    private static String decode(byte[] bytes) {
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            text = new String(bytes, Charset.forName("windows-1252"));
        }
        return text.startsWith("\uFEFF") ? text.substring(1) : text;
    }
}
