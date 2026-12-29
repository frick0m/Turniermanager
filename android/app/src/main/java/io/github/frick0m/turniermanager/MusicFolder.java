package io.github.frick0m.turniermanager;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Musikordner über das Storage Access Framework (Spezifikation 7.1, Doc/Android.md
 * Entscheidung 6): nur lesend, nur der gewählte Ordner, nichts wird kopiert. Die
 * ID eines Titels ist sein Pfad relativ zum Ordner, wie in electron/musicFolder.js.
 */
final class MusicFolder {

    private static final int MAX_TRACKS = 5000;
    private static final int MAX_DEPTH = 6;
    private static final int MAX_ID_LENGTH = 1000;
    private static final String KEY_URI = "uri";
    private static final String KEY_NAME = "name";
    private static final String[] COLUMNS = { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE };

    private final ContentResolver resolver;
    private final SharedPreferences store;
    /** Titel der letzten Auflistung. Nur sie werden ausgeliefert; gelesen auch vom Thread der WebView. */
    private volatile Map<String, Uri> tracks = Collections.emptyMap();

    MusicFolder(Context context) {
        resolver = context.getContentResolver();
        store = context.getSharedPreferences("musikordner", Context.MODE_PRIVATE);
    }

    /** Adresse des gewählten Ordners oder null. */
    Uri uri() {
        String saved = store.getString(KEY_URI, null);
        return saved == null ? null : Uri.parse(saved);
    }

    String name() {
        return store.getString(KEY_NAME, "Musikordner");
    }

    /** Übernimmt den Ordner dauerhaft (auch nach einem Neustart) und gibt den bisherigen frei. */
    void choose(Uri tree) {
        // Name zuerst: Scheitert das Lesen, bleibt keine Freigabe zurück.
        String name = Documents.displayName(resolver, rootOf(tree));
        resolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Uri previous = uri();
        store.edit().putString(KEY_URI, tree.toString()).putString(KEY_NAME, name).commit();
        tracks = Collections.emptyMap();
        if (previous != null && !previous.equals(tree)) release(previous);
    }

    private void release(Uri tree) {
        try {
            resolver.releasePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException e) {
            // Freigabe war schon entzogen
        }
    }

    /** Liest den Ordner neu ein. */
    List<String> list() throws IOException {
        Uri tree = uri();
        Map<String, Uri> found = new LinkedHashMap<>();
        if (tree != null) {
            try {
                requireExists(rootOf(tree));
                walk(tree, DocumentsContract.getTreeDocumentId(tree), "", 0, found);
            } catch (IOException | RuntimeException e) {
                tracks = Collections.emptyMap();
                throw new CodedException("FOLDER_UNAVAILABLE", "Musikordner „" + name() + "“ ist nicht lesbar");
            }
        }
        tracks = Collections.unmodifiableMap(found);
        return new ArrayList<>(found.keySet());
    }

    /** Dokument eines Titels oder null, wenn er nicht im gewählten Ordner liegt. */
    Uri find(String trackId) {
        return trackId == null ? null : tracks.get(trackId);
    }

    private static Uri rootOf(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    private void requireExists(Uri document) throws IOException {
        try (Cursor cursor = resolver.query(document, COLUMNS, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) throw new IOException("Ordner fehlt");
        }
    }

    private void walk(Uri tree, String folderId, String prefix, int depth, Map<String, Uri> found) throws IOException {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, folderId);
        try (Cursor cursor = resolver.query(children, COLUMNS, null, null, null)) {
            if (cursor == null) throw new IOException("Ordner nicht lesbar");
            while (cursor.moveToNext() && found.size() < MAX_TRACKS) {
                String documentId = cursor.getString(0);
                String name = cursor.getString(1);
                if (name == null || name.startsWith(".") || name.contains("/")) continue;
                String id = prefix + name;
                if (Document.MIME_TYPE_DIR.equals(cursor.getString(2))) {
                    if (depth < MAX_DEPTH) walkSubfolder(tree, documentId, id + "/", depth + 1, found);
                } else if (MediaTypes.isAudio(name) && id.length() <= MAX_ID_LENGTH) {
                    found.put(id, DocumentsContract.buildDocumentUriUsingTree(tree, documentId));
                }
            }
        }
    }

    /** Ein nicht lesbarer Unterordner wird übergangen. */
    private void walkSubfolder(Uri tree, String folderId, String prefix, int depth, Map<String, Uri> found) {
        try {
            walk(tree, folderId, prefix, depth, found);
        } catch (IOException | RuntimeException e) {
            // übergehen
        }
    }
}
