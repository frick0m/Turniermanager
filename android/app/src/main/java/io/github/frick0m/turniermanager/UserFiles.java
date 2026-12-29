package io.github.frick0m.turniermanager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.regex.Pattern;

/** Eigene Signaltöne und Logo als Kopie im privaten App-Speicher (Spezifikation 5.8, 10.2), wie electron/userFiles.js. */
final class UserFiles {

    private static final long MAX_BYTES = 20 * 1024 * 1024;
    private static final Pattern VALID_ID = Pattern.compile("(signal|logo)-[a-z0-9]+\\.[a-z0-9]{2,5}");

    private final File directory;

    UserFiles(File directory) {
        this.directory = directory;
    }

    /** @throws IllegalArgumentException bei unbekannter Art */
    static String mimeFilter(String kind) {
        if ("signal".equals(kind)) return "audio/*";
        if ("logo".equals(kind)) return "image/*";
        throw new IllegalArgumentException("Unbekannte Dateiart „" + kind + "“");
    }

    /** Kopiert die Datei und liefert ihre ID. */
    String add(String kind, String name, InputStream content) throws IOException {
        boolean allowed = "signal".equals(kind) ? MediaTypes.isAudio(name) : MediaTypes.isImage(name);
        if (!allowed) throw new IllegalArgumentException("Dieser Dateityp wird nicht unterstützt: " + name);
        String id = kind + "-" + Long.toString(System.currentTimeMillis(), 36) + "." + MediaTypes.extensionOf(name);
        Files.createDirectories(directory.toPath());
        File temp = new File(directory, id + ".tmp");
        try {
            try (FileOutputStream out = new FileOutputStream(temp)) {
                Documents.copy(content, out, MAX_BYTES);
                out.getFD().sync();
            }
            Files.move(temp.toPath(), new File(directory, id).toPath(), StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(temp.toPath());
        }
        return id;
    }

    /** Datei zu einer ID oder null; nur Namen direkt in diesem Ordner. */
    File find(String id) {
        if (id == null || !VALID_ID.matcher(id).matches()) return null;
        File file = new File(directory, id);
        return file.isFile() ? file : null;
    }
}
