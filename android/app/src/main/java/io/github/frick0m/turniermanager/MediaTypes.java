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

    /**
     * Name mit erlaubter Endung. Die Auswahl über „Audio“ bzw. „Bilder“ liefert unter älteren Android-Versionen
     * nur den Titel ohne Endung; dann bestimmt der gemeldete Typ die Endung. Unbekannte Typen ändern nichts.
     */
    static String withExtension(String name, String mimeType) {
        if (isAudio(name) || isImage(name)) return name;
        String extension = extensionForType(mimeType);
        return extension == null ? name : name + "." + extension;
    }

    private static String extensionForType(String mimeType) {
        if (mimeType == null) return null;
        switch (mimeType.toLowerCase(Locale.ROOT)) {
            case "audio/mpeg":
            case "audio/mp3":
                return "mp3";
            case "audio/mp4":
            case "audio/x-m4a":
                return "m4a";
            case "audio/aac":
            case "audio/aac-adts":
                return "aac";
            case "audio/ogg":
            case "application/ogg":
                return "ogg";
            case "audio/wav":
            case "audio/x-wav":
                return "wav";
            case "audio/flac":
            case "audio/x-flac":
                return "flac";
            case "audio/webm":
                return "webm";
            case "image/png":
                return "png";
            case "image/jpeg":
                return "jpg";
            case "image/svg+xml":
                return "svg";
            default:
                return null;
        }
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
