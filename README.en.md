# HushZlibReader

[简体中文](./README.md) · **English**

A desktop reader for reflowable Litera books opened from Z-Library. Fade the paper behind the text without dimming the letters.

Download from [GitHub Releases](https://github.com/originNis/hush-zlib-reader/releases). Choose the x64 EXE installer for Windows or the universal DMG for Apple silicon and Intel Macs.

## Try it

1. Select **进入 Z-Library** to open the library. To change the HTTPS address, open **设置** in the top right of the launcher and select **保存** to save. Close all library and reader windows to return to the launcher.
2. Search for a book and select **Read Online** on its detail page. Read in the same window and press **F3** to go back.
3. Once text loads, click **纯文字** or press **F2**. The toolbar, progress bar and sidebar disappear. The paper starts fully transparent. Each illustration becomes an inline `[图片]` marker. The marker matches the text and changes color slightly on hover. Hover for one second to preview it and move away to dismiss it, or focus the marker with Tab and press Enter.
4. In text mode the toolbar stays hidden, even on hover. Hold **Alt** (Mac **Option**) and drag to move the window. Use the same modifier with **↑ / ↓** for paper opacity or **I** to switch text color. **Esc** or **F2** restores the original controls.

Select **设置** to the left of **纯文字** for the same settings as on the launcher. The panel closes when the pointer leaves. Select **保存** to apply changes to the library address or boss key. The reader also lets you adjust text transparency immediately from 0% (opaque) to 100% (invisible). Both reading modes share the setting, stored locally per reader origin. Images and paper opacity remain unchanged.

The library and reader share a window size. The default is 960 × 720. Resize and close the window to reopen it centered at its last normal size.

**Global boss key**　Press `Ctrl + \` on Windows or `⌘ + \` on macOS to hide visible reader windows. Press again to restore them, even from another app. In **设置**, click **全局老板键**, press a new shortcut and select **保存**. Choose another combination if registration fails. F2 and F3 alone are reserved for reading.

Enable **老板键恢复时最小化** to restore windows minimized to the taskbar or Dock. Click the window icon when ready to read. This option is off by default.

With a saved page, select **继续阅读** to reopen the last reader, book details, search or profile page. The full URL stays on your device and may contain temporary credentials. Litera manages reading progress. If a link expires, open the book again from the library home page.

Text mode requires a recognizable Litera text layout. Scans, image-only books, PDFs and some custom layouts are unsupported. Use content you have permission to access. Verify the domain before signing in and keep temporary reading links private.

## Development

Install Node.js 24, pnpm 11, stable Rust and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/). The app uses WebView2 on Windows and WKWebView on macOS. Transparent windows require the macOS private API option.

On Windows, run `. ./scripts/env.ps1` first in a dedicated PowerShell 7 session from the project root to keep temporary files, build caches and WebView2 data on the project drive. Shared Rust and pnpm dependencies use the configured toolchain locations.

```sh
pnpm install --frozen-lockfile
pnpm desktop
```

To test and build without launching the reader:

```sh
pnpm test
cargo test --manifest-path src-tauri/Cargo.toml
pnpm exec tauri build --no-bundle
```

The Windows executable is `src-tauri/target/release/hush-zlib-reader.exe`. By default it stores browser data in `HushZlibReader.data` alongside the executable unless `WEBVIEW2_USER_DATA_FOLDER` is set.

[MIT](./LICENSE) · Independent project, unaffiliated with Z-Library and Litera Reader.
