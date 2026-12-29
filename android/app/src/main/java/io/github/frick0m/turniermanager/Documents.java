package io.github.frick0m.turniermanager;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Lesen von Dokumenten, die der Benutzer in einem Systemdialog gewählt hat. */
final class Documents {

    private static final int BUFFER_BYTES = 64 * 1024;

    private Documents() {}

    /** Gewähltes Dokument oder null, wenn der Dialog abgebrochen wurde. */
    static Uri chosen(ActivityResult result) {
        Intent data = result.getData();
        return result.getResultCode() == android.app.Activity.RESULT_OK && data != null ? data.getData() : null;
    }

    static String displayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) return cursor.getString(0);
        }
        return "Datei";
    }

    static InputStream open(ContentResolver resolver, Uri uri) throws IOException {
        InputStream in = resolver.openInputStream(uri);
        if (in == null) throw new CodedException("UNREADABLE", "Die Datei ist nicht lesbar.");
        return in;
    }

    static byte[] readAll(ContentResolver resolver, Uri uri, long maxBytes) throws IOException {
        try (InputStream in = open(resolver, uri)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            copy(in, out, maxBytes);
            return out.toByteArray();
        }
    }

    /** Bricht ab, sobald die Datei größer ist als erlaubt. */
    static void copy(InputStream in, OutputStream out, long maxBytes) throws IOException {
        byte[] buffer = new byte[BUFFER_BYTES];
        long total = 0;
        for (int count = in.read(buffer); count >= 0; count = in.read(buffer)) {
            total += count;
            if (total > maxBytes) throw new IllegalArgumentException("Die Datei ist zu groß.");
            out.write(buffer, 0, count);
        }
    }
}
