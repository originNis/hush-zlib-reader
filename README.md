# HushZlibReader

**简体中文** · [English](./README.en.md)

在桌面上阅读 Z-Library 的 Litera 流式电子书。可单独降低纸张底色的不透明度，保留清晰的文字。

**开发预览** · Windows 与 macOS 为目标平台。尚未发布正式安装包。

## 试读

1. 点击「进入 Z-Library」。如需更换 HTTPS 书库地址，打开启动页右上角的「设置」，修改后点击「保存」。关闭所有书库和阅读窗口即可返回启动页。
2. 搜索图书，打开详情并选 **Read Online**，在当前窗口阅读。按 **F3** 返回上页。
3. 等正文出现，点右上角「纯文字」或按 **F2**。进度条、目录和工具栏收起，背景默认全透明，插图会缩成行内的 `[图片]`。标记和正文同色，悬停时字色略变，停留 1 秒即可预览，移开即收起。也可按 Tab 聚焦标记，再按回车键预览。
4. 鼠标移到右上角可调节底色、切换黑白字色或拖动窗口。按 **Esc** 或 **F2** 还原，使用原站目录和阅读设置。

点击「纯文字」左侧的齿轮，打开与启动页相同的设置面板。鼠标移出面板会自动收起，书库地址和老板键需点击「保存」才生效。阅读页还可即时调整文字透明度。0% 为完全不透明，100% 为完全透明。普通阅读和纯文字模式共用此设置，按阅读站点保存在本机，不影响底色和图片。

书库和阅读页共用窗口尺寸。首次打开默认为 960 × 720，调整大小并关闭窗口后，下次打开会按上次的普通窗口尺寸居中显示。

**全局老板键**　Windows 按 `Ctrl + \`，macOS 按 `⌘ + \` 隐藏当前窗口，再按一次恢复。其他应用在前台时也可使用。要修改键位，请在启动页右上角打开「设置」，点击「全局老板键」输入框，按下新快捷键并保存。若注册失败，请换用其他组合。单独的 F2、F3 保留给阅读操作。

开启「老板键恢复时最小化」后，再按老板键只将窗口恢复到任务栏或 Dock。点击窗口图标后才显示正文。此项默认关闭。

有浏览记录时，启动页会显示「继续阅读」，点击即可重开最近的阅读、图书详情、搜索或个人资料页。完整地址仅保存在本机，可能包含临时凭据。阅读进度由 Litera 管理。如果地址已失效，请从首页重新打开书籍。

只在识别到 Litera 的可重排文字后提供纯文字按钮。扫描件、PDF 和部分特殊排版不适用。仅使用你有权访问的内容。请确认域名可信后再登录，勿分享带有临时凭据的阅读链接。

## 本地开发

需要 Node.js 24、pnpm 11、稳定版 Rust 和 [Tauri 2 平台依赖](https://v2.tauri.app/start/prerequisites/)。Windows 使用 WebView2，macOS 使用 WKWebView，透明窗口启用了 macOS 私有 API。

Windows 开发时，先在项目根目录的独立 PowerShell 7 会话执行 `. ./scripts/env.ps1`，将临时文件、构建缓存和 WebView2 数据留在项目所在盘。Rust 与 pnpm 的共享依赖沿用机器上的工具链配置。

```sh
pnpm install --frozen-lockfile
pnpm desktop
```

以下命令仅做检查和构建，不启动阅读器。

```sh
pnpm test
cargo test --manifest-path src-tauri/Cargo.toml
pnpm exec tauri build --no-bundle
```

Windows 可执行文件在 `src-tauri/target/release/hush-zlib-reader.exe`。直接运行时默认在程序旁的 `HushZlibReader.data` 存储浏览数据，可通过 `WEBVIEW2_USER_DATA_FOLDER` 指定其他目录。

[MIT](./LICENSE) · 独立项目，与 Z-Library 和 Litera Reader 无官方关联。
