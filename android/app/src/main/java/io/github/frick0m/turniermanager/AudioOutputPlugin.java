package io.github.frick0m.turniermanager;

import android.content.Context;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Meldet „change“, wenn ein Audio-Ausgang dazukommt oder wegfällt (Spezifikation 5.8, 12). */
@CapacitorPlugin(name = "AudioOutput")
public class AudioOutputPlugin extends Plugin {

    private final AudioDeviceCallback callback = new AudioDeviceCallback() {
        /** Android meldet beim Anmelden zuerst alle vorhandenen Geräte; das ist kein Wechsel. */
        private boolean known = false;

        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] devices) {
            if (known) notifyIfOutput(devices);
            known = true;
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] devices) {
            notifyIfOutput(devices);
        }
    };

    @Override
    public void load() {
        audioManager().registerAudioDeviceCallback(callback, null);
    }

    @Override
    protected void handleOnDestroy() {
        audioManager().unregisterAudioDeviceCallback(callback);
    }

    private AudioManager audioManager() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private void notifyIfOutput(AudioDeviceInfo[] devices) {
        for (AudioDeviceInfo device : devices) {
            if (device.isSink()) {
                notifyListeners("change", new JSObject());
                return;
            }
        }
    }
}
