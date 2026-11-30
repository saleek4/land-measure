package com.simplesolve.measureall;

import android.content.Context;
import android.location.GnssStatus;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Reads which GNSS frequencies this phone really tracks (L1, L5): Gnss.start / stop, event "status". */
@CapacitorPlugin(name = "Gnss")
public class GnssPlugin extends Plugin {
    private GnssStatus.Callback cb;

    private LocationManager lm() {
        return (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
    }

    @PluginMethod
    public void start(PluginCall call) {
        stopCb();
        if (Build.VERSION.SDK_INT < 26) { call.reject("needs Android 8"); return; }
        cb = new GnssStatus.Callback() {
            @Override
            public void onSatelliteStatusChanged(GnssStatus s) {
                int total = s.getSatelliteCount(), used = 0, l1 = 0, l5 = 0, l5used = 0, known = 0;
                for (int i = 0; i < total; i++) {
                    boolean u = s.usedInFix(i);
                    if (u) used++;
                    if (!s.hasCarrierFrequencyHz(i)) continue;
                    known++;
                    double f = s.getCarrierFrequencyHz(i);
                    if (f >= 1164e6 && f <= 1189e6) { l5++; if (u) l5used++; }
                    else if (f >= 1559e6 && f <= 1610e6) l1++;
                }
                JSObject o = new JSObject();
                o.put("total", total); o.put("used", used); o.put("l1", l1); o.put("l5", l5);
                o.put("l5used", l5used); o.put("known", known);
                notifyListeners("status", o);
            }
        };
        try {
            lm().registerGnssStatusCallback(cb, new Handler(Looper.getMainLooper()));
            call.resolve();
        } catch (Throwable e) {
            cb = null;
            call.reject("no location permission");
        }
    }

    private void stopCb() {
        if (cb != null) { try { lm().unregisterGnssStatusCallback(cb); } catch (Throwable e) { } cb = null; }
    }

    @PluginMethod
    public void stop(PluginCall call) { stopCb(); call.resolve(); }

    @Override
    protected void handleOnDestroy() { stopCb(); }
}
