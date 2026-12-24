package io.github.jaehun213.islandstakes;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** 웹에 올라간 게임을 전체 화면으로 여는 앱. 메뉴바를 꺼내도 게임 크기는 그대로고 메뉴바가 그 위에 잠깐 비쳐 덮인다. */
public class MainActivity extends Activity {
  private WebView web;
  private String url;
  private boolean moved; // 진행을 막 옮겨 받았는지

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    url = getString(R.string.url);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.sea));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setUseWideViewPort(true);
    s.setTextZoom(100); // 폰의 글자 크기 설정이 게임 화면 배치를 밀지 않게 한다
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setUserAgentString(s.getUserAgentString() + " IslandStakesApp"); // 게임이 앱에서 열린 것을 안다
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        return !r.getUrl().toString().startsWith(url); // 게임 밖 주소는 열지 않는다
      }
      @Override public void onPageFinished(WebView v, String u) {
        if (moved) v.clearHistory(); // 옮기기 전 게임으로 뒤로 가지 않게 한다
        moved = false;
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
        recreate(); // 메모리가 모자라 그림이 꺼지면 앱이 죽지 않고 저장된 진행으로 다시 연다
        return true;
      }
    });
    getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
    getWindow().setDecorFitsSystemWindows(false);
    setContentView(web);
    web.loadUrl(url);
    // 최근 앱 목록에서 다시 열면 예전 주소가 또 온다. 그때는 묻지 않는다
    if ((getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) takeSave(getIntent());
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    takeSave(i);
  }

  /** 아무 웹페이지나 이 주소를 부를 수 있으므로 꼭 물어본 뒤에 바꾼다. */
  private void takeSave(Intent i) {
    setIntent(new Intent());
    String save = i.getData() == null ? null : i.getData().getQueryParameter("d");
    if (save == null) return;
    new AlertDialog.Builder(this).setMessage(R.string.ask).setNegativeButton(R.string.no, null)
      .setPositiveButton(R.string.yes, (d, w) -> {
        moved = true;
        web.loadUrl(url + "?moved=" + System.currentTimeMillis() + "#save=" + Uri.encode(save));
      }).show();
  }

  @Override public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    if (!focus) return;
    WindowInsetsController c = getWindow().getInsetsController();
    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    c.hide(WindowInsets.Type.systemBars());
  }

  @Override public void onBackPressed() {
    if (web.canGoBack()) web.goBack(); // 게임이 창을 닫거나 "한 번 더 누르면 나가요"를 보여 준다
    else super.onBackPressed();
  }

  @Override protected void onPause() {
    super.onPause();
    web.onPause();
  }

  @Override protected void onResume() {
    super.onResume();
    web.onResume();
  }

  @Override protected void onDestroy() {
    super.onDestroy();
    web.destroy();
  }
}
