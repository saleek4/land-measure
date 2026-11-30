package com.simplesolve.measureall;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.HashMap;
import java.util.Map;

/** Air pressure (barometer), light and magnetic field sensor for the web code: Sensors.has / start / stop, event "reading". */
@CapacitorPlugin(name = "Sensors")
public class SensorsPlugin extends Plugin {
    private final Map<String, SensorEventListener> active = new HashMap<>();

    private int typeOf(String name) {
        if ("pressure".equals(name)) return Sensor.TYPE_PRESSURE;
        if ("light".equals(name)) return Sensor.TYPE_LIGHT;
        if ("magnet".equals(name)) return Sensor.TYPE_MAGNETIC_FIELD;
        return -1;
    }

    private SensorManager sm() {
        return (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    }

    @PluginMethod
    public void has(PluginCall call) {
        JSObject r = new JSObject();
        int t = typeOf(call.getString("name", ""));
        boolean ok = false;
        try { ok = t >= 0 && sm().getDefaultSensor(t) != null; } catch (Throwable e) { ok = false; }
        r.put("ok", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void start(PluginCall call) {
        final String name = call.getString("name", "");
        int t = typeOf(name);
        Sensor s = t >= 0 ? sm().getDefaultSensor(t) : null;
        if (s == null) { call.reject("no sensor"); return; }
        stopOne(name);
        SensorEventListener l = new SensorEventListener() {
            public void onSensorChanged(SensorEvent e) {
                JSObject o = new JSObject();
                o.put("name", name);
                o.put("value", "magnet".equals(name) ? Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]) : e.values[0]);
                notifyListeners("reading", o);
            }
            public void onAccuracyChanged(Sensor sensor, int accuracy) {}
        };
        active.put(name, l);
        sm().registerListener(l, s, SensorManager.SENSOR_DELAY_UI);
        call.resolve();
    }

    private void stopOne(String name) {
        SensorEventListener l = active.remove(name);
        if (l != null) { try { sm().unregisterListener(l); } catch (Throwable e) { } }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        String name = call.getString("name", "");
        if (name.isEmpty()) { for (String k : new java.util.ArrayList<>(active.keySet())) stopOne(k); }
        else stopOne(name);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        for (String k : new java.util.ArrayList<>(active.keySet())) stopOne(k);
    }
}
