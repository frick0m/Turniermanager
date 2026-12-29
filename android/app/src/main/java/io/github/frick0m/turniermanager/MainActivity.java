package io.github.frick0m.turniermanager;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalFilesPlugin.class);
        registerPlugin(LocalMediaPlugin.class);
        registerPlugin(TextDocumentsPlugin.class);
        registerPlugin(AudioOutputPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        allowScaledPage();
    }

    /** Die WebView beachtet die Seitenbreite aus capacitorViewport.js und zeigt die Seite ganz (Smartphones). */
    private void allowScaledPage() {
        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
    }
}
