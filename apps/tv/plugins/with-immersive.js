// Full screen on a phone used as a TV box: hides the status and navigation bars (a swipe from the edge brings
// them back for a moment) and hides them again whenever the app regains focus. A TV has no such bars, so this
// changes nothing there. Added to MainActivity at each `expo prebuild`; addImmersive() is also run by hand on
// an already generated android/ folder: node plugins/with-immersive.js android/app/src/main/java/tube/own/tv/MainActivity.kt
const { withMainActivity } = require("expo/config-plugins");

const MARK = "// owntube: immersive";

function addImmersive(source) {
  if (source.includes(MARK)) return source;
  const imports = [
    "import android.view.View",
    "import android.view.WindowInsets",
    "import android.view.WindowInsetsController",
  ];
  let out = source.replace("import android.os.Bundle\n", `import android.os.Bundle\n${imports.join("\n")}\n`);
  const methods = `
  ${MARK}: no status or navigation bar on a phone driven as a TV box.
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars()
  }

  private fun hideSystemBars() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      window.insetsController?.let {
        it.hide(WindowInsets.Type.systemBars())
        it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      }
    } else {
      @Suppress("DEPRECATION")
      window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
          or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
          or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
    }
  }
`;
  const anchor = "    super.onCreate(null)\n  }\n";
  if (!out.includes(anchor)) throw new Error("with-immersive: MainActivity.onCreate not found");
  return out.replace(anchor, anchor + methods);
}

module.exports = (config) =>
  withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== "kt") throw new Error("with-immersive: expects a Kotlin MainActivity");
    cfg.modResults.contents = addImmersive(cfg.modResults.contents);
    return cfg;
  });
module.exports.addImmersive = addImmersive;

if (require.main === module) {
  const fs = require("node:fs");
  const file = process.argv[2];
  fs.writeFileSync(file, addImmersive(fs.readFileSync(file, "utf8")));
  console.log(`plein écran ajouté à ${file}`);
}
