package io.github.frick0m.turniermanager;

import java.util.Locale;

/** Erlaubte Mediendateien nach Endung, wie auf dem Desktop (electron/musicFolder.js, userFiles.js). */
final class MediaTypes {

    private MediaTypes() {}

    /** Endung in Kleinbuchstaben ohne Punkt, "" ohne Endung. */
    static String extensionOf(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    static boolean isAudio(String name) {
        return typeOf(name).startsWith("audio/");
    }

    static boolean isImage(String name) {
        return typeOf(name).startsWith("image/");
    }

    static String typeOf(String name) {
        switch (extensionOf(name)) {
            case "mp3":
                return "audio/mpeg";
            case "m4a":
                return "audio/mp4";
            case "aac":
                return "audio/aac";
            case "ogg":
            case "oga":
            case "opus":
                return "audio/ogg";
            case "wav":
                return "audio/wav";
            case "flac":
                return "audio/flac";
            case "webm":
                return "audio/webm";
            case "png":
                return "image/png";
            case "jpg":
            case "jpeg":
                return "image/jpeg";
            case "svg":
                return "image/svg+xml";
            default:
                return "application/octet-stream";
        }
    }
}
