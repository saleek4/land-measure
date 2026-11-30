package com.simplesolve.measureall;

import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.HandlerThread;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Daily steps. The phone's hardware step counter (TYPE_STEP_COUNTER) counts walking steps all the time with very
 * little battery; it is a running total since the phone was switched on. This worker reads it about every
 * 15 minutes and adds the new steps to today's total. Everything stays in this app's private storage.
 */
public class StepsWorker extends Worker {
    static final String PREFS = "measureall_steps";
    static final String WORK = "measureall_daily_steps";

    public StepsWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    @NonNull
    @Override
    public Result doWork() {
        float v = readCounter(getApplicationContext(), 10000);
        if (v >= 0) sample(getApplicationContext(), v);
        return Result.success();
    }

    static Sensor sensor(Context c) {
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        return sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    /** Current value of the step counter, or -1 when it gives nothing within the time limit. */
    static float readCounter(Context c, long timeoutMs) {
        final SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (s == null) return -1;
        final float[] out = {-1};
        final CountDownLatch done = new CountDownLatch(1);
        HandlerThread ht = new HandlerThread("steps-read");
        ht.start();
        SensorEventListener l = new SensorEventListener() {
            public void onSensorChanged(SensorEvent e) { if (out[0] < 0) { out[0] = e.values[0]; done.countDown(); } }
            public void onAccuracyChanged(Sensor sensor, int accuracy) {}
        };
        try {
            sm.registerListener(l, s, SensorManager.SENSOR_DELAY_NORMAL, new Handler(ht.getLooper()));
            done.await(timeoutMs, TimeUnit.MILLISECONDS);
        } catch (Throwable ignored) {
        } finally {
            try { sm.unregisterListener(l); } catch (Throwable ignored) {}
            ht.quitSafely();
        }
        return out[0];
    }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    /** Adds the steps since the last reading to today. After a restart the counter starts again from 0. */
    static synchronized void sample(Context c, float v) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        float last = p.getFloat("last", -1);
        JSONObject days;
        try { days = new JSONObject(p.getString("days", "{}")); } catch (Throwable e) { days = new JSONObject(); }
        if (last >= 0) {
            float d = v >= last ? v - last : v;
            if (d > 0 && d < 60000) {
                String k = today();
                try { days.put(k, days.optLong(k, 0) + (long) d); } catch (Throwable ignored) {}
            }
        }
        // keep about 400 days
        if (days.length() > 400) {
            List<String> keys = new ArrayList<>();
            for (Iterator<String> it = days.keys(); it.hasNext(); ) keys.add(it.next());
            Collections.sort(keys);
            for (int i = 0; i < keys.size() - 400; i++) days.remove(keys.get(i));
        }
        p.edit().putFloat("last", v).putLong("lastT", System.currentTimeMillis()).putString("days", days.toString()).apply();
    }
}
