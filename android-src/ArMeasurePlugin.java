package com.simplesolve.measureall;

import android.app.Activity;
import android.content.Intent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.ar.core.ArCoreApk;

/** JS side: Capacitor.Plugins.ArMeasure.available() and .measure() */
@CapacitorPlugin(name = "ArMeasure")
public class ArMeasurePlugin extends Plugin {

    @PluginMethod
    public void available(PluginCall call) {
        JSObject r = new JSObject();
        try {
            ArCoreApk.Availability a = ArCoreApk.getInstance().checkAvailability(getContext());
            r.put("ok", a.isSupported() || a.isTransient());
            r.put("state", a.name());
        } catch (Throwable e) {
            r.put("ok", false);
            r.put("state", "ERROR");
        }
        call.resolve(r);
    }

    @PluginMethod
    public void measure(PluginCall call) {
        Intent i = new Intent(getContext(), ArMeasureActivity.class);
        startActivityForResult(call, i, "measureDone");
    }

    @ActivityCallback
    private void measureDone(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            JSObject o = new JSObject();
            o.put("meters", result.getData().getDoubleExtra("meters", 0));
            call.resolve(o);
        } else {
            call.reject("cancelled");
        }
    }
}
