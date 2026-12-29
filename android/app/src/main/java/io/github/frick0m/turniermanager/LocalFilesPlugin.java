package io.github.frick0m.turniermanager;

import android.content.pm.PackageInfo;
import android.os.Build;
import android.webkit.WebView;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.nio.file.NoSuchFileException;

/**
 * Dateien im privaten App-Speicher für web/platform/capacitor.js. Die Oberfläche
 * nennt nur Plan-IDs, nie Pfade. Fehlercodes wie in web/platform/contract.js.
 * Capacitor ruft alle Methoden nacheinander in einem eigenen Thread auf.
 */
@CapacitorPlugin(name = "LocalFiles")
public class LocalFilesPlugin extends Plugin {

    private PlanDirectory plans;
    private LogFile log;

    @Override
    public void load() {
        File root = getContext().getFilesDir();
        plans = new PlanDirectory(new File(root, "turnierplaene"));
        log = new LogFile(new File(root, "logs"));
        String start = describeStart();
        execute(() -> appendQuietly("[info] [app] " + start));
    }

    @PluginMethod
    public void listPlans(PluginCall call) {
        run(call, () -> {
            JSArray entries = new JSArray();
            for (String id : plans.ids()) {
                entries.put(new JSObject().put("id", id).put("content", plans.read(id)));
            }
            return new JSObject().put("plans", entries);
        });
    }

    @PluginMethod
    public void readPlan(PluginCall call) {
        run(call, () -> new JSObject().put("content", plans.read(call.getString("id"))));
    }

    @PluginMethod
    public void writePlan(PluginCall call) {
        run(call, () -> {
            String content = call.getString("content");
            if (content == null) throw new IllegalArgumentException("Planinhalt fehlt");
            plans.write(call.getString("id"), content);
            return new JSObject();
        });
    }

    @PluginMethod
    public void removePlan(PluginCall call) {
        run(call, () -> {
            plans.remove(call.getString("id"));
            return new JSObject();
        });
    }

    @PluginMethod
    public void appendLog(PluginCall call) {
        appendQuietly(call.getString("line", ""));
        call.resolve();
    }

    private interface FileAction {
        JSObject execute() throws IOException;
    }

    private void run(PluginCall call, FileAction action) {
        try {
            call.resolve(action.execute());
        } catch (IllegalArgumentException e) {
            call.reject(e.getMessage(), "INVALID_ARGUMENT");
        } catch (NoSuchFileException e) {
            call.reject("Plan nicht gefunden", "NOT_FOUND");
        } catch (IOException e) {
            call.reject("Dateizugriff fehlgeschlagen: " + e.getMessage(), "STORAGE_FAILED");
        }
    }

    /** Ein Fehler beim Protokollieren darf die App nie stören. */
    private void appendQuietly(String line) {
        try {
            log.append(line);
        } catch (IOException e) {
            Logger.error("Protokoll nicht schreibbar", e);
        }
    }

    /** Startdiagnose wie electron/startDiagnostics.js: Versionen und Gerät, keine persönlichen Daten. */
    private String describeStart() {
        PackageInfo webView = WebView.getCurrentWebViewPackage();
        return String.format(
            "Start, Version %s, Android %s (API %d), %s %s, WebView %s",
            appVersion(),
            Build.VERSION.RELEASE,
            Build.VERSION.SDK_INT,
            Build.MANUFACTURER,
            Build.MODEL,
            webView == null ? "unbekannt" : webView.packageName + " " + webView.versionName
        );
    }

    private String appVersion() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return "unbekannt";
        }
    }
}
