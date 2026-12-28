# HushZlibReader

**简体中文** · [English](./README.en.md)

一款为 Z-Library 在线阅读设计的轻量桌面阅读器。

打开一本书，按 **F2**，窗口边框、目录和进度条就会收起，只留下浮在桌面上的正文。背景可以完全透明，文字依然清晰。需要暂时离开时，按全局老板键隐藏整个窗口，再按一次恢复。

[运行程序](#运行程序) · [开始阅读](#开始阅读) · [快捷键](#快捷键) · [常见问题](#常见问题)

## 运行程序

从 [GitHub Releases](https://github.com/originNis/hush-zlib-reader/releases) 下载。Windows x64 选择 `.exe` 安装程序，Apple 芯片和 Intel Mac 共用同一个 `.dmg`。安装后打开 HushZlibReader，跳到[开始阅读](#开始阅读)。

### 从源码构建

从源码构建需要 Git、Node.js 24、pnpm 11、稳定版 Rust 和 [Tauri 2 平台依赖](https://v2.tauri.app/start/prerequisites/)。在 Windows 上使用 PowerShell，在 macOS 上使用终端。

```sh
git clone --branch dev https://github.com/originNis/hush-zlib-reader.git
cd hush-zlib-reader
pnpm install --frozen-lockfile
pnpm exec tauri build --no-bundle
```

构建完成后，从项目根目录运行对应平台的程序。

| 平台 | 启动命令 |
| --- | --- |
| Windows | `.\src-tauri\target\release\hush-zlib-reader.exe` |
| macOS | `./src-tauri/target/release/hush-zlib-reader` |

### 发布新版本

合并或直接推送到 `main` 会自动发布。仅修改 Markdown 或 `docs/` 时跳过自动发布。新的自动构建会取消同平台尚未完成的旧自动构建。手动发布时，打开 [Actions → Release](https://github.com/originNis/hush-zlib-reader/actions/workflows/release.yml)，点击 **Run workflow**，选择 `main`。其他分支会跳过发布。

每个平台最多构建 30 分钟，跨次复用 pnpm 和 Rust 依赖缓存。发布后核对正式附件的名称、大小和上传状态，再删除本次运行的临时安装包。构建中断或清理失败时，临时附件保留 1 天。

两个平台都通过测试并打包成功后，工作流会使用仓库自带的 `GITHUB_TOKEN` 发布安装包、SHA-256 校验文件和更新记录。版本号取自 `src-tauri/tauri.conf.json`，补丁号加上工作流运行编号。例如基础版本为 `0.1.0` 时，首次运行为 `v0.1.1`。重试沿用原编号，重新手动触发会生成新版本。

## 开始阅读

1. **进入书库。** 点击「进入 Z-Library」。默认入口为 `https://z-library.sk/`。如果你平时使用其他地址，点右上角「设置」，填写可信的 HTTPS 入口并保存。登录前请核对域名。
2. **打开一本书。** 搜索书名，在图书详情页点击 **Read Online**。Litera Reader 会在当前窗口打开。只有提供在线阅读的图书能走这一步。
3. **切换纯文字模式。** 等正文出现后，按 **F2** 或点击右上角「纯文字」。按 **F2** 或 **Esc** 还原，即可使用原站目录和阅读设置。
4. **调整窗口。** 拖动窗口边缘改变大小。纯文字模式下，按住 Alt（macOS 用 Option）并用鼠标左键拖动窗口。下次打开会沿用上次的窗口大小并居中显示。

有浏览记录后，启动页会出现「继续阅读」。它会重新打开上次保存的网页，可能是书籍正文、图书详情或搜索结果。书内进度由 Litera Reader 管理。

### 调整显示效果

纯文字模式下工具栏完全隐藏，移到右上角也不会弹出。按 F2 或 Esc 还原后可打开设置。想让桌面完全透出来、文字保持实色，把下面两项都设为 **0%**。

| 设置 | 在哪里调 | 0% | 100% |
| --- | --- | --- | --- |
| 背景不透明度 | 纯文字模式下按 Alt / Option + ↑ 或 ↓，每次调整 5% | 完全透明 | 完全不透明 |
| 文字透明度 | 「纯文字」左侧的齿轮 | 文字完全可见 | 文字不可见 |

- **切换字色**　纯文字模式下按 Alt / Option + I 切换黑白字色。背景杂乱时，可适当调高背景不透明度。
- **查看插图**　插图会缩成行内的 `[图片]`。鼠标悬停时，下方细线会在 1 秒内走满，随后展开预览。移开鼠标即可收起。图片按原书显示尺寸预览，窗口放不下时等比缩小。
- **保存设置**　文字透明度在两种阅读模式下都即时生效，按阅读站点记忆。阅读页的设置面板会在鼠标移出后自动收起，修改书库地址或老板键后请先点「保存」。

## 快捷键

| 操作 | Windows | macOS |
| --- | --- | --- |
| 全局隐藏或恢复窗口 | `Ctrl + \` | `⌘ + \` |
| 切换纯文字模式 | `F2` | `F2` |
| 返回上一页 | `F3` | `F3` |
| 退出纯文字模式 | `Esc` | `Esc` |
| 预览插图 | `Tab` 选中标记后按 `Enter` | `Tab` 选中标记后按 `Return` |

老板键在其他应用位于前台时也能使用。打开「设置」，点击「全局老板键」输入框，按下想用的快捷键并保存。若提示已被占用，请换一组按键。单独的 F2 和 F3 已留给阅读操作。

如果不希望恢复时直接显示正文，开启「老板键恢复时最小化」。再次按老板键后，点击任务栏或 Dock 中的窗口图标再继续阅读。

## 常见问题

**为什么没有「纯文字」按钮？**

等 Litera Reader 加载出正文后再试。纯文字模式需要能随窗口宽度重新排版的文字。扫描件、PDF 和部分特殊排版暂不支持。

**为什么「继续阅读」能用，书库首页却打不开？**

书库和阅读器可能使用不同域名。先在浏览器里打开设置中的书库地址。如果也打不开，请检查网络和代理设置，或更换你确认可用的 HTTPS 入口。

**为什么继续阅读时提示链接失效？**

阅读链接可能带有临时凭据。请从书库首页重新打开图书详情，点击 **Read Online** 获取新链接。

**登录和浏览记录存在哪里？**

书库地址、快捷键和最近页面保存在本机。Windows 版默认将浏览数据放在程序旁的 `HushZlibReader.data` 目录中。移动程序时若没有一并移动该目录，可能需要重新登录。请勿分享该目录或包含临时凭据的完整阅读链接。

## 本地开发

项目使用 Tauri 2、Rust、React 和 TypeScript。Windows 使用 WebView2，macOS 使用 WKWebView。macOS 透明窗口启用了私有 API。

安装依赖后，在项目根目录运行以下命令。

```sh
pnpm desktop
```

运行测试和构建检查。

```sh
pnpm test
cargo test --manifest-path src-tauri/Cargo.toml
pnpm build
```

Windows 开发时，可在独立的 PowerShell 7 会话中先执行 `. ./scripts/env.ps1`，将临时文件和构建缓存放在项目所在盘。该脚本会将 WebView2 数据目录设为 `.cache/webview`，与直接运行正式构建时的默认目录分开。

## 许可

[MIT](./LICENSE) · 本项目独立开发，与 Z-Library 和 Litera Reader 无官方关联。请仅阅读你有权访问的内容。
