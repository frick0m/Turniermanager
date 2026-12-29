package io.github.frick0m.turniermanager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Turnierpläne als JSON-Dateien im privaten App-Speicher (Spezifikation 8.1, 9), wie electron/planStore.js. */
final class PlanDirectory {

    private static final String EXTENSION = ".json";
    private static final int MAX_ID_LENGTH = 100;
    private static final Pattern INVALID_ID = Pattern.compile("[<>:\"/\\\\|?*\\x00-\\x1f]|^\\s*$|[. ]$");

    private final File directory;

    PlanDirectory(File directory) {
        this.directory = directory;
    }

    List<String> ids() {
        List<String> ids = new ArrayList<>();
        String[] names = directory.list();
        if (names == null) return ids;
        for (String name : names) {
            if (name.endsWith(EXTENSION)) ids.add(name.substring(0, name.length() - EXTENSION.length()));
        }
        return ids;
    }

    /** @throws NoSuchFileException wenn es den Plan nicht gibt */
    String read(String id) throws IOException {
        return new String(Files.readAllBytes(pathOf(id)), StandardCharsets.UTF_8);
    }

    /** Schreibt erst eine temporäre Datei und benennt sie dann um (kein halb geschriebener Plan). */
    void write(String id, String content) throws IOException {
        Path target = pathOf(id);
        Files.createDirectories(directory.toPath());
        File temp = new File(directory, id + EXTENSION + ".tmp");
        try {
            try (FileOutputStream out = new FileOutputStream(temp)) {
                out.write(content.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
            }
            Files.move(temp.toPath(), target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp.toPath());
        }
    }

    /** @throws NoSuchFileException wenn es den Plan nicht gibt */
    void remove(String id) throws IOException {
        Files.delete(pathOf(id));
    }

    /** Lässt nur Namen direkt in diesem Ordner zu. */
    private Path pathOf(String id) {
        if (id == null || id.length() > MAX_ID_LENGTH || INVALID_ID.matcher(id).find()) {
            throw new IllegalArgumentException("Ungültige Plan-ID „" + id + "“");
        }
        return new File(directory, id + EXTENSION).toPath();
    }
}
