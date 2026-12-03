# DSH Excalidraw 白板

DeepSeek Harness Web GUI 的 Excalidraw 白板面板。它会汇总 **整个 DSH profile** 里的所有白板，而不只是当前工作区。

包名：`@halo1699/excalidraw-board`（已发布到 npm；同一个包也可从 Git 地址或本地目录安装）。

> 英文版说明见 [README.md](README.md)。

## 安装

需要一个带插件管理器（Web 侧边栏里的 **Plugins**）的 DSH profile。
在 DSH `0.2.2-rc.5` 上测试通过。

### 从 npm 安装（推荐）

```text
@halo1699/excalidraw-board
```

把它粘贴到 **Plugins → Add plugin** 即可。包里已经包含构建好的 `client.js`，
使用者机器上**不需要任何构建步骤**。

npm 安装是 DSH **唯一能列出版本并就地更新**的安装来源：插件管理器会从 registry 读取已
发布的版本，逐个按 `engines.dsh` 检查与当前 DSH 的兼容性，然后通过 **Plugins → Versions**
替换已安装的副本。Git 安装不提供版本信息，这两件事都做不到。

### 从 Git 仓库安装

1. 打开 DSH Web GUI 的 **Plugins → Add plugin**。
2. 粘贴仓库地址，例如：

   ```text
   https://github.com/halo1699/excalidraw-board
   ```

   `github:halo1699/excalidraw-board` 以及 Gitee / GitLab 的 HTTPS 地址同样可用。
3. 选择 **Install**（若 DSH 询问，再点 **Enable now**）。仓库里已经包含构建好的
   `client.js`，使用者机器上**不需要任何构建步骤**。
4. 如果面板图标没有立刻出现，刷新一次页面即可；DSH 在页面启动时加载客户端插件。

> Git 安装不适用 DSH 的 **Versions** 面板。要升级，请先卸载再重新安装仓库状态
> （或把仓库加入插件市场索引，见下文）。

### 从插件市场安装（Discover 标签页）

本仓库发布了插件市场索引，DSH 可以在 **Discover** 标签页里提供本插件，并检查是否有更新版本：

1. 打开 DSH Web GUI 的 **Plugins → Discover**。
2. 添加索引地址：

   ```text
   https://raw.githubusercontent.com/halo1699/excalidraw-board/main/market-index.json
   ```

3. 浏览条目并安装。

索引中的每个版本都**固定到具体的 Git commit**，因此安装结果精确且可复现。发布新版本后，
索引会报告它，Plugins 页面可以直接就地更新已安装的副本。

索引由 `tools/generate-index.mjs` 依据已发布的标签生成，并用 DSH 官方的
`dsh-plugin-market-index` 校验器验证：

```bash
node tools/generate-index.mjs          # 重新生成 market-index.json
node tools/generate-index.mjs --check  # 索引过期时失败
```

### 从本地目录安装

```text
git clone <repo> dsh-excalidraw-board
```

然后在 **Plugins → Add plugin** 中选择该绝对目录，或把目录作为安装目标传入。
以链接方式安装的目录，只有在你自己想重新构建 `client.js` 时才需要在 `build/`
下执行 `pnpm install`。

### 卸载

关闭插件只会移除面板和 `excalidraw` 工具，你的 `.excalidraw` 文件仍然留在工作区里。

## 功能说明

- 在侧边栏面板列表中新增 **白板** 条目。点击后在中央区域打开；点 **返回对话** 可回到会话。
- **自动发现** `.excalidraw` 文件，范围包括：
  - DSH 中注册的所有 Workspace（`workspaceRegistry`），包含 `excalidraw/`、
    `参考模板/` 等嵌套目录，也包括工作区根目录；
  - 所有尚未被 Workspace 覆盖的、活跃会话的工作目录；
  - 一个可选配置的 `storageDir`（旧版安装遗留）。
- 左侧栏按工作区分组展示画板（最近修改的排在前面），支持折叠分组、按名称 / 路径 /
  工作区搜索。工作区内部按**真实目录结构**显示为**可折叠的文件夹树**：文件夹是独立的
  行，带折叠箭头、文件夹图标和内部画板数量；每一层都缩进一级，每级祖先有一条竖直参考线，
  父子关系一目了然。顶部标题栏显示当前打开画板所属的工作区。
- 编辑器是 [Excalidraw](https://github.com/excalidraw/excalidraw) 0.18.0，已本地打包，
  运行在独立的 React island 中。支持画图、文字、图形、图片、导出和 Excalidraw 素材库。
- **嵌入式编辑器的边缘控件已隐藏**：面板自带工具栏和画板列表，编辑器自带的边缘控件
  （左下角的撤销/重做、缩放、素材库触发器，「侧边栏常驻」切换，整个底栏，右上角按钮，
  工具提示条）都会重复占空间，因此隐藏。隐藏规则只作用于面板自己的画布容器。
  快捷键仍然可用：撤销/重做 `Ctrl`/`Cmd`+`Z` 与 `Ctrl`/`Cmd`+`Y`，缩放 `Ctrl`+滚轮
  和 `Ctrl`+`0`，命令面板 `Ctrl`/`Cmd`+`/`。
- 编辑自动保存（防抖）到磁盘。当文件在磁盘上发生变化时（例如 Agent 保存过）面板会
  重新读取；列表每 15 秒、窗口获得焦点时以及手动点击都会刷新。
- 面板实时跟随 DSH：Excalidraw 会随 `theme/change` 切换明暗主题，界面语言跟随
  `locale/change`，上次打开的画板从本地存储恢复。
- 每个画板都有一个由绝对路径推导出的稳定 id，因此不同工作区里的同名文件不会混淆。

## 存储方式

画板就是普通的 `.excalidraw` JSON 文件。通过工具新建的画板会存到调用会话所属工作区的
`<workspace>/excalidraw/`（由 `subdir` 决定）。面板的新建对话框默认使用当前打开画板的
工作区，其次是上次使用的工作区，也可以手动选择任意工作区。工作区内部任何位置已存在的
`.excalidraw` 文件都会出现在列表中，并可就地编辑。

扫描工作区时会跳过体积大或无关的目录（`node_modules`、`.git`、`dist`、`build`、
`out`、`.cache` 等），最多深入 6 层目录，每个工作区最多 20000 个条目。以工作区集合为键的
扫描缓存让 15 秒的轮询保持轻量。

每个工作区都会列出，包括空工作区；空分组提供"在此工作区新建画板"，可以直接在那里建板。

## 并发编辑

面板每次保存都会带上加载时的文件修改时间作为 `baseMtime`。如果文件在此之前已被其他程序
改动（例如 Agent 先保存了），Host 会返回 `409 conflict`，面板随即询问是重新加载磁盘版本
还是覆盖写入。保存使用临时文件原子重命名；保存失败不会把面板卡死：**放弃更改** 会清空未保存
的画布，以便打开其他画板或关闭面板。存在未保存更改时关闭页面，浏览器会弹出未保存提示。

## 配置

`cordis.patch.yml` 中的可选配置项：

| 配置项 | 含义 | 默认值 |
|---|---|---|
| `storageDir` | 额外作为根目录处理的文件夹（旧版安装遗留） | 无 |
| `subdir` | 新建画板时使用的子目录 | `excalidraw` |
| `cacheMs` | 工作区重新扫描的最小间隔（毫秒） | `2000` |

## Agent 工具

`excalidraw` 工具向 Agent 暴露同一份索引。`list` 汇总所有工作区并返回稳定 id；`read`、
`save`、`delete`、`rename` 接受 `id`（推荐）或唯一的 `name`。

| 动作 | 参数 | 结果 |
|---|---|---|
| `list` | 可选 `query`、`root` | `{ roots, drawings }`，含 id 和绝对路径 |
| `read` | `id` 或 `name` | `{ id, name, relPath, content, … }` |
| `save` | `id` + `content`，或 `name` + `content` + 可选 `root`/`dir` | 保存后的条目 |
| `create` | `name`，可选 `root`、`dir` | 新建的条目 |
| `delete` | `id` 或 `name` | `{ ok, id, name, rootTitle }` |
| `rename` | `id` 或 `name`，`to` | `{ ok, id, name, rootTitle }` |

`root` 可以是工作区 id、绝对路径或工作区标题；不填时使用调用会话所属的工作区。

## 本地 HTTP 路由

面板通过 `/local/excalidraw`（`/state`、`/doc`、`/rename`、`/hello`、`/diag`）与 Host 通信。
`/doc` 对未知 id 返回 `404`，当保存时的 `baseMtime` 已过期则返回 `409`。
`/diag` 会报告发现到的根目录和客户端模块行，在面板加载不出来时很有用。

## 从源码构建

构建好的 `client.js` 已经提交到仓库，因此使用者永远不需要构建。要修改面板或升级
Excalidraw：

```bash
cd build
pnpm install        # 或：npm install
node build.mjs      # 写入 ../client.js
```

`build.mjs` 是跨平台的（会按当前操作系统 / 架构解析 esbuild 二进制），并从
`../package.json` 读取模块 id，因此改包名只需要重新构建。建议使用 Node.js 18 或更高版本。

## 安全与隐私

- Host 只在 DSH 注册为 Workspace 的目录（以及活跃会话目录和可选的 `storageDir`）中查找
  `.excalidraw` 文件，绝不上传。
- 面板的本地接口由 DSH 自己的 Web 服务在 `/local/excalidraw` 提供，并带同源校验，
  不会单独暴露端口。
- 保存操作写入所选工作区内部，使用临时文件原子重命名。删除画板即删除其文件。
- 唯一的外部请求是从 `registry.npmmirror.com` / `cdn.jsdelivr.net` 加载的 Excalidraw
  字体与 CSS 资源；没有埋点。

## 已知限制

- 编辑器字体（手写体、中日韩字体等）首次使用时从公共 CDN 加载
  （`registry.npmmirror.com`，回退 `jsdelivr.net`）；无网络时回退到系统字体。
- 文件变化通过轮询工作区索引感知（面板内 15 秒一次），而不是文件系统监听。
- 从面板外部重命名或删除当前打开的画板时，会在下次刷新发现文件已消失后关闭该画板。

## 许可

MIT。详见 [LICENSE](LICENSE) 与 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)；
内置的 Excalidraw、React、ReactDOM 均为 MIT 许可，许可证文本见 `licenses/`。
