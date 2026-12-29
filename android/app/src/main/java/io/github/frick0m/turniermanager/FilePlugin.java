package io.github.frick0m.turniermanager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import java.io.IOException;
import java.nio.file.NoSuchFileException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Gemeinsame Basis der Plugins mit Dateizugriff: Fehler als Vertragscode melden, Langes im Hintergrund. */
abstract class FilePlugin extends Plugin {

    interface FileAction {
        JSObject execute() throws IOException;
    }

    /** Eigener Thread, damit z. B. ein großer Musikordner das Speichern des Turnierstands nicht aufhält. */
    private final ExecutorService background = Executors.newSingleThreadExecutor();

    final void run(PluginCall call, FileAction action) {
        try {
            call.resolve(action.execute());
        } catch (CodedException e) {
            call.reject(e.getMessage(), e.code);
        } catch (IllegalArgumentException e) {
            call.reject(e.getMessage(), "INVALID_ARGUMENT");
        } catch (NoSuchFileException e) {
            call.reject("Datei nicht gefunden", "NOT_FOUND");
        } catch (IOException | RuntimeException e) {
            // Fremde Datei-Apps können beliebige Fehler auslösen; keiner davon darf die App beenden.
            call.reject("Dateizugriff fehlgeschlagen: " + e.getMessage(), "STORAGE_FAILED");
        }
    }

    final void runInBackground(PluginCall call, FileAction action) {
        background.execute(() -> run(call, action));
    }

    static JSObject status(String status) {
        return new JSObject().put("status", status);
    }

    @Override
    protected void handleOnDestroy() {
        background.shutdown();
    }
}
