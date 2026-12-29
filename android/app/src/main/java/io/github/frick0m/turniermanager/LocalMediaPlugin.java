package io.github.frick0m.turniermanager;

import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Musikordner, eigene Signaltöne und Logo (Doc/Android.md A5). Ausgeliefert werden sie von LocalContentClient. */
@CapacitorPlugin(name = "LocalMedia")
public class LocalMediaPlugin extends FilePlugin {

    private MusicFolder music;
    private UserFiles userFiles;

    @Override
    public void load() {
        music = new MusicFolder(getContext());
        userFiles = new UserFiles(new File(getContext().getFilesDir(), "dateien"));
        getBridge().setWebViewClient(new LocalContentClient(getBridge(), music, userFiles));
    }

    @PluginMethod
    public void chooseMusicFolder(PluginCall call) {
        startActivityForResult(call, new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), "musicFolderChosen");
    }

    @ActivityCallback
    private void musicFolderChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri tree = Documents.chosen(result);
        runInBackground(call, () -> {
            if (tree == null) return status("cancelled");
            music.choose(tree);
            return status("ok").put("folder", folderInfo());
        });
    }

    @PluginMethod
    public void getMusicFolder(PluginCall call) {
        run(call, () -> new JSObject().put("folder", folderInfo()));
    }

    @PluginMethod
    public void listTracks(PluginCall call) {
        runInBackground(call, () -> new JSObject().put("ids", new JSArray(music.list())));
    }

    @PluginMethod
    public void hasTrack(PluginCall call) {
        call.resolve(new JSObject().put("found", music.find(call.getString("id")) != null));
    }

    @PluginMethod
    public void importUserFile(PluginCall call) {
        String type;
        try {
            type = UserFiles.mimeFilter(call.getString("kind"));
        } catch (IllegalArgumentException e) {
            call.reject(e.getMessage(), "INVALID_ARGUMENT");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type);
        startActivityForResult(call, intent, "userFileChosen");
    }

    @ActivityCallback
    private void userFileChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = Documents.chosen(result);
        runInBackground(call, () -> {
            if (uri == null) return status("cancelled");
            ContentResolver resolver = getContext().getContentResolver();
            String name = MediaTypes.withExtension(Documents.displayName(resolver, uri), resolver.getType(uri));
            try (InputStream content = Documents.open(resolver, uri)) {
                String id = userFiles.add(call.getString("kind"), name, content);
                return status("ok").put("file", new JSObject().put("id", id).put("name", name));
            }
        });
    }

    @PluginMethod
    public void hasUserFile(PluginCall call) {
        call.resolve(new JSObject().put("found", userFiles.find(call.getString("id")) != null));
    }

    private JSObject folderInfo() {
        Uri uri = music.uri();
        if (uri == null) return null;
        String id = UUID.nameUUIDFromBytes(uri.toString().getBytes(StandardCharsets.UTF_8)).toString();
        return new JSObject().put("id", id).put("name", music.name());
    }
}
