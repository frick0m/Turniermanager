package io.github.frick0m.turniermanager;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.Instant;

/** Technisches Protokoll (Spezifikation 11.5 Nr. 16): 2 × 512 KB, ohne Turnierinhalte, wie electron/logFile.js. */
final class LogFile {

    private static final String FILE_NAME = "turniermanager.log";
    private static final long MAX_BYTES = 512 * 1024;

    private final File directory;

    LogFile(File directory) {
        this.directory = directory;
    }

    void append(String line) throws IOException {
        Files.createDirectories(directory.toPath());
        File file = new File(directory, FILE_NAME);
        if (file.length() >= MAX_BYTES) {
            Files.move(file.toPath(), new File(directory, FILE_NAME + ".1").toPath(), StandardCopyOption.REPLACE_EXISTING);
        }
        String entry = Instant.now() + " " + line.replaceAll("\\r?\\n", " ⏎ ") + "\n";
        Files.write(file.toPath(), entry.getBytes(StandardCharsets.UTF_8), StandardOpenOption.CREATE, StandardOpenOption.APPEND);
    }
}
