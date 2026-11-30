package com.simplesolve.measureall;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/** Daily steps for the web code: Steps.status / enable / disable / history. See StepsWorker. */
@CapacitorPlugin(name = "Steps", permissions = {
    @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
})
public class StepsPlugin extends Plugin {

    private SharedPreferences prefs() { return getContext().getSharedPreferences(StepsWorker.PREFS, Context.MODE_PRIVATE); }

    private boolean permOk() {
        return Build.VERSION.SDK_INT < 29 || getPermissionState("activity") == PermissionState.GRANTED;
    }

    private String permWord() {
        if (Build.VERSION.SDK_INT < 29) return "granted";
        PermissionState s = getPermissionState("activity");
        return s == PermissionState.GRANTED ? "granted" : s == PermissionState.DENIED ? "denied" : "prompt";
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ok", StepsWorker.sensor(getContext()) != null);
        r.put("perm", permWord());
        r.put("on", prefs().getBoolean("on", false));
        call.resolve(r);
    }

    @PluginMethod
    public void enable(PluginCall call) {
        if (StepsWorker.sensor(getContext()) == null) { call.reject("no step sensor"); return; }
        if (!permOk()) { requestPermissionForAlias("activity", call, "permDone"); return; }
        turnOn(call);
    }

    @PermissionCallback
    private void permDone(PluginCall call) {
        if (permOk()) turnOn(call); else call.reject("permission denied");
    }

    private void turnOn(PluginCall call) {
        prefs().edit().putBoolean("on", true).apply();
        PeriodicWorkRequest w = new PeriodicWorkRequest.Builder(StepsWorker.class, 15, TimeUnit.MINUTES).build();
        WorkManager.getInstance(getContext()).enqueueUniquePeriodicWork(StepsWorker.WORK, ExistingPeriodicWorkPolicy.KEEP, w);
        float v = StepsWorker.readCounter(getContext(), 3000);
        if (v >= 0) StepsWorker.sample(getContext(), v);
        status(call);
    }

    @PluginMethod
    public void disable(PluginCall call) {
        WorkManager.getInstance(getContext()).cancelUniqueWork(StepsWorker.WORK);
        prefs().edit().putBoolean("on", false).remove("last").apply();
        status(call);
    }

    @PluginMethod
    public void history(PluginCall call) {
        boolean on = prefs().getBoolean("on", false);
        if (on && permOk()) {
            float v = StepsWorker.readCounter(getContext(), 3000);
            if (v >= 0) StepsWorker.sample(getContext(), v);
        }
        JSObject r = new JSObject();
        try { r.put("days", new JSObject(prefs().getString("days", "{}"))); } catch (Throwable e) { r.put("days", new JSObject()); }
        r.put("on", on);
        r.put("perm", permWord());
        call.resolve(r);
    }
}
