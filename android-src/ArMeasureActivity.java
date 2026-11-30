package com.simplesolve.measureall;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.ar.core.Anchor;
import com.google.ar.core.ArCoreApk;
import com.google.ar.core.Camera;
import com.google.ar.core.Config;
import com.google.ar.core.Coordinates2d;
import com.google.ar.core.DepthPoint;
import com.google.ar.core.Frame;
import com.google.ar.core.HitResult;
import com.google.ar.core.Plane;
import com.google.ar.core.Point;
import com.google.ar.core.Session;
import com.google.ar.core.Trackable;
import com.google.ar.core.TrackingState;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.List;

import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * Full-screen camera view that measures the straight distance between two points with ARCore
 * (like Apple's Measure app). Aim the circle at a point, tap Mark, aim at the second point, tap Mark.
 * Returns {"meters": double} to the caller.
 */
public class ArMeasureActivity extends Activity implements GLSurfaceView.Renderer {
    private static final int REQ_CAMERA = 71;

    private GLSurfaceView glView;
    private Overlay overlay;
    private TextView hint, bigNum;
    private Button bMain, bAgain;
    private Session session;
    private boolean installRequested = false;

    // GL
    private int texId = -1, prog;
    private int aPos, aTex;
    private FloatBuffer quad, quadTex;
    private final float[] quadCoords = {-1f, -1f, -1f, 1f, 1f, -1f, 1f, 1f};
    private boolean viewportChanged = true;
    private int vw = 1, vh = 1;

    // measuring state (GL thread writes, UI thread reads)
    private Anchor anchorA, anchorB;
    private volatile boolean markRequested = false, resetRequested = false;
    private volatile int stage = 0; // 0 wait first point, 1 wait second point, 2 done
    private volatile float[] hitPos = null; // where the circle points now
    private volatile boolean tracking = false;
    private volatile double meters = 0;
    private final float[] view = new float[16], proj = new float[16], vp = new float[16];
    private int lastUiStage = -1;
    private String lastUiText = "";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout root = new FrameLayout(this);
        glView = new GLSurfaceView(this);
        glView.setPreserveEGLContextOnPause(true);
        glView.setEGLContextClientVersion(2);
        glView.setEGLConfigChooser(8, 8, 8, 8, 16, 0);
        glView.setRenderer(this);
        glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        glView.setWillNotDraw(false);
        root.addView(glView, new FrameLayout.LayoutParams(-1, -1));
        overlay = new Overlay(this);
        root.addView(overlay, new FrameLayout.LayoutParams(-1, -1));

        int p = dp(14);
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.VERTICAL);
        top.setPadding(p, dp(36), p, p);
        top.setBackgroundColor(0x88000000);
        hint = new TextView(this);
        hint.setTextColor(Color.WHITE);
        hint.setTextSize(15);
        hint.setText("Starting the camera...");
        bigNum = new TextView(this);
        bigNum.setTextColor(Color.WHITE);
        bigNum.setTextSize(30);
        bigNum.setTypeface(Typeface.DEFAULT_BOLD);
        bigNum.setText("");
        top.addView(hint);
        top.addView(bigNum);
        root.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER);
        bottom.setPadding(p, p, p, dp(28));
        bottom.setBackgroundColor(0x88000000);
        Button bCancel = new Button(this);
        bCancel.setText("Close");
        bCancel.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { setResult(RESULT_CANCELED); finish(); } });
        bAgain = new Button(this);
        bAgain.setText("Again");
        bAgain.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { resetRequested = true; } });
        bMain = new Button(this);
        bMain.setText("Mark point");
        bMain.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                if (stage == 2) {
                    Intent r = new Intent();
                    r.putExtra("meters", meters);
                    setResult(RESULT_OK, r);
                    finish();
                } else markRequested = true;
            }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.setMargins(dp(4), 0, dp(4), 0);
        bottom.addView(bCancel, lp);
        bottom.addView(bAgain, lp);
        bottom.addView(bMain, lp);
        root.addView(bottom, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
        setContentView(root);

        quad = fb(quadCoords);
        quadTex = ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private static FloatBuffer fb(float[] a) {
        FloatBuffer f = ByteBuffer.allocateDirect(a.length * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        f.put(a);
        f.position(0);
        return f;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
            return;
        }
        startSession();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_CAMERA && (res.length == 0 || res[0] != PackageManager.PERMISSION_GRANTED)) {
            hint.setText("The camera permission is needed to measure. Allow it in the phone settings for Land Alavu.");
        }
    }

    private void startSession() {
        try {
            if (session == null) {
                ArCoreApk.InstallStatus st = ArCoreApk.getInstance().requestInstall(this, !installRequested);
                if (st == ArCoreApk.InstallStatus.INSTALL_REQUESTED) { installRequested = true; return; }
                session = new Session(this);
                Config c = new Config(session);
                c.setUpdateMode(Config.UpdateMode.LATEST_CAMERA_IMAGE);
                c.setPlaneFindingMode(Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL);
                c.setFocusMode(Config.FocusMode.AUTO);
                if (session.isDepthModeSupported(Config.DepthMode.AUTOMATIC)) c.setDepthMode(Config.DepthMode.AUTOMATIC);
                session.configure(c);
            }
            session.resume();
            glView.onResume();
            viewportChanged = true;
        } catch (Exception e) {
            hint.setText("AR is not available on this phone: " + e.getClass().getSimpleName() + " (Google Play Services for AR may be missing).");
            session = null;
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (session != null) {
            glView.onPause();
            session.pause();
        }
    }

    @Override
    protected void onDestroy() {
        if (session != null) { session.close(); session = null; }
        super.onDestroy();
    }

    // ---------- GL ----------
    @Override
    public void onSurfaceCreated(GL10 gl, EGLConfig cfg) {
        GLES20.glClearColor(0f, 0f, 0f, 1f);
        int[] t = new int[1];
        GLES20.glGenTextures(1, t, 0);
        texId = t[0];
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        String vs = "attribute vec4 a_Position;attribute vec2 a_TexCoord;varying vec2 v_TexCoord;"
                + "void main(){gl_Position=a_Position;v_TexCoord=a_TexCoord;}";
        String fs = "#extension GL_OES_EGL_image_external : require\nprecision mediump float;"
                + "varying vec2 v_TexCoord;uniform samplerExternalOES sTexture;"
                + "void main(){gl_FragColor=texture2D(sTexture,v_TexCoord);}";
        int v = shader(GLES20.GL_VERTEX_SHADER, vs), f = shader(GLES20.GL_FRAGMENT_SHADER, fs);
        prog = GLES20.glCreateProgram();
        GLES20.glAttachShader(prog, v);
        GLES20.glAttachShader(prog, f);
        GLES20.glLinkProgram(prog);
        aPos = GLES20.glGetAttribLocation(prog, "a_Position");
        aTex = GLES20.glGetAttribLocation(prog, "a_TexCoord");
    }

    private static int shader(int type, String src) {
        int s = GLES20.glCreateShader(type);
        GLES20.glShaderSource(s, src);
        GLES20.glCompileShader(s);
        return s;
    }

    @Override
    public void onSurfaceChanged(GL10 gl, int w, int h) {
        vw = w;
        vh = h;
        GLES20.glViewport(0, 0, w, h);
        viewportChanged = true;
    }

    @Override
    public void onDrawFrame(GL10 gl) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT | GLES20.GL_DEPTH_BUFFER_BIT);
        if (session == null) return;
        try {
            session.setCameraTextureName(texId);
            if (viewportChanged) {
                int rot = getWindowManager().getDefaultDisplay().getRotation();
                session.setDisplayGeometry(rot, vw, vh);
                viewportChanged = false;
            }
            Frame frame = session.update();
            Camera cam = frame.getCamera();
            drawBackground(frame);
            tracking = cam.getTrackingState() == TrackingState.TRACKING;

            if (resetRequested) {
                resetRequested = false;
                if (anchorA != null) anchorA.detach();
                if (anchorB != null) anchorB.detach();
                anchorA = null;
                anchorB = null;
                stage = 0;
            }
            float[] hp = null;
            if (tracking) {
                List<HitResult> hits = frame.hitTest(vw / 2f, vh / 2f);
                for (HitResult h : hits) {
                    Trackable tr = h.getTrackable();
                    boolean ok = (tr instanceof Plane && ((Plane) tr).isPoseInPolygon(h.getHitPose()))
                            || (tr instanceof DepthPoint)
                            || (tr instanceof Point && ((Point) tr).getOrientationMode() == Point.OrientationMode.ESTIMATED_SURFACE_NORMAL);
                    if (ok) {
                        hp = h.getHitPose().getTranslation();
                        if (markRequested && stage < 2) {
                            Anchor a = h.createAnchor();
                            if (stage == 0) { anchorA = a; stage = 1; } else { anchorB = a; stage = 2; }
                        }
                        break;
                    }
                }
            }
            markRequested = false;
            hitPos = hp;

            float[] pa = anchorA != null && anchorA.getTrackingState() == TrackingState.TRACKING ? anchorA.getPose().getTranslation() : null;
            float[] pb = anchorB != null && anchorB.getTrackingState() == TrackingState.TRACKING ? anchorB.getPose().getTranslation() : null;
            double d = Double.NaN;
            if (pa != null && pb != null) d = dist(pa, pb);
            else if (pa != null && hp != null) d = dist(pa, hp);
            if (stage == 2 && !Double.isNaN(d)) meters = d;

            cam.getProjectionMatrix(proj, 0, 0.05f, 100f);
            cam.getViewMatrix(view, 0);
            Matrix.multiplyMM(vp, 0, proj, 0, view, 0);
            overlay.set(project(pa), project(pb != null ? pb : (stage == 1 ? hp : null)), stage, tracking);
            pushUi(d);
        } catch (Throwable e) {
            // a dropped frame is fine
        }
    }

    private void drawBackground(Frame frame) {
        if (frame.hasDisplayGeometryChanged()) {
            frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES, quad, Coordinates2d.TEXTURE_NORMALIZED, quadTex);
        }
        if (frame.getTimestamp() == 0) return;
        GLES20.glDisable(GLES20.GL_DEPTH_TEST);
        GLES20.glDepthMask(false);
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId);
        GLES20.glUseProgram(prog);
        quad.position(0);
        quadTex.position(0);
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 0, quad);
        GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 0, quadTex);
        GLES20.glEnableVertexAttribArray(aPos);
        GLES20.glEnableVertexAttribArray(aTex);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        GLES20.glDisableVertexAttribArray(aPos);
        GLES20.glDisableVertexAttribArray(aTex);
        GLES20.glDepthMask(true);
        GLES20.glEnable(GLES20.GL_DEPTH_TEST);
    }

    private static double dist(float[] a, float[] b) {
        double x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
        return Math.sqrt(x * x + y * y + z * z);
    }

    /** world point -> screen pixels, or null when it is behind the camera */
    private float[] project(float[] w) {
        if (w == null) return null;
        float[] in = {w[0], w[1], w[2], 1f}, out = new float[4];
        Matrix.multiplyMV(out, 0, vp, 0, in, 0);
        if (out[3] <= 0.0001f) return null;
        float nx = out[0] / out[3], ny = out[1] / out[3];
        return new float[]{(nx * 0.5f + 0.5f) * vw, (1f - (ny * 0.5f + 0.5f)) * vh};
    }

    private void pushUi(double d) {
        final int st = stage;
        final String num = Double.isNaN(d) ? "" : String.format(java.util.Locale.US, "%.2f m", d);
        final String text;
        if (!tracking) text = "Move the phone slowly so it can find the ground...";
        else if (st == 0) text = hitPos == null ? "Point the circle at a surface (ground, wall) and move slowly" : "Put the circle on the first point and tap Mark point";
        else if (st == 1) text = "Now move to the second point, put the circle on it and tap Mark point";
        else text = "Done. Tap Use to send this length to the app. Works best within about 5 m.";
        final String key = st + "|" + text + "|" + num;
        if (key.equals(lastUiText)) return;
        lastUiText = key;
        runOnUiThread(new Runnable() {
            public void run() {
                hint.setText(text);
                bigNum.setText(num);
                bMain.setText(st == 2 ? "Use " + num : "Mark point");
                bMain.setEnabled(st == 2 ? !num.isEmpty() : (tracking && hitPos != null));
                bAgain.setEnabled(st > 0);
            }
        });
    }

    /** thin drawing layer: the circle in the middle, the two points and the line */
    private static class Overlay extends View {
        private final Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG), dot = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
        private volatile float[] a, b;
        private volatile int st;
        private volatile boolean ok;

        Overlay(Context c) {
            super(c);
            ring.setStyle(Paint.Style.STROKE);
            ring.setStrokeWidth(4f);
            dot.setStyle(Paint.Style.FILL);
            line.setStrokeWidth(6f);
            line.setColor(0xFFFFD54F);
        }

        void set(float[] pa, float[] pb, int stage, boolean tracking) {
            a = pa;
            b = pb;
            st = stage;
            ok = tracking;
            postInvalidate();
        }

        @Override
        protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f;
            ring.setColor(ok ? 0xFFFFFFFF : 0x88FFFFFF);
            if (st < 2) {
                c.drawCircle(cx, cy, 34f, ring);
                c.drawCircle(cx, cy, 4f, dot);
            }
            float[] pa = a, pb = b;
            if (pa != null && pb != null) c.drawLine(pa[0], pa[1], pb[0], pb[1], line);
            else if (pa != null && st == 1) c.drawLine(pa[0], pa[1], cx, cy, line);
            dot.setColor(0xFF4CAF50);
            if (pa != null) c.drawCircle(pa[0], pa[1], 14f, dot);
            if (pb != null && st == 2) c.drawCircle(pb[0], pb[1], 14f, dot);
        }
    }
}
