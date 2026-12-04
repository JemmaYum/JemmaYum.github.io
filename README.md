# OMNIA · Mirror Lake

个人网站 V1.0。当前场景包含天空与云层，以及线装书和纵向风琴折页。两者各自负责入场、退场和翻页；`src/scene/createSubjectManager.js` 负责注册主体、切换顺序和镜头过渡。

## 启动

需要 Node.js 24 或更高版本和 npm。在 Windows 上双击 `start-studio.bat`，脚本会在缺少依赖时运行 `npm ci`，启动本地开发服务器，并打开工作台。

也可以手动运行：

```bash
npm ci
npm run api
npm run dev
```

- 工作台：`http://127.0.0.1:5173/studio`
- 书本工作台：`http://127.0.0.1:5173/books`
- 展示页：`http://127.0.0.1:5173/`
- 混合书本模型验证：`http://127.0.0.1:5173/hybrid-test.html`
- 生产构建：`npm run build`

## 操作

- 按住鼠标左键拖动：在阅读视角附近环视。
- 普通滚轮：拉近或拉远镜头。
- 折页显示时按住 Shift 使用滚轮：调整阅读进度。
- 工作台“主体”：在折页和书本之间切换，先播放当前主体退场，再播放下一主体入场。
- 工作台“翻页”：控制当前主体上一页、下一页。
- 书本工作台：按书创建、命名、调整封面与绸带，管理有序内页。单张上传图片上限 10 MB。
- 配色与内页排版分别保存。内页可选择等比留白、满版裁切、横向图文、纵向图文，或按开本比例自动选择；上传图片保持原始宽高比。

## 数据保存与迁移

开发服务器使用 `data/omnia.sqlite` 保存书本、每本书的有序内页、独立配色、排版方案和天空预设。书本封面与内页图片仍保存在 `public/assets/books/`，数据库记录图片路径。数据库文件由 `.gitignore` 排除；备份本地编辑状态时应同时备份数据库和图片。

第一次运行 `npm run db:migrate` 或启动开发服务器，会将现有 `public/books.json`、`public/book-pages.json` 和 `public/sky-presets.json` 导入 SQLite。原版手帐的 32 页默认顺序来自 `src/objects/book/bookConfig.js`，旧的替换图片会归入原版手帐。迁移不会删除旧映射或图片。重复运行迁移不会重复导入。

每次写入数据库后，服务器会导出 `public/books.json` 和 `public/sky-presets.json` 供静态构建读取。这些 JSON 是快照；开发服务器以 SQLite 为准。静态构建能展示已保存内容，但不提供编辑接口。

## 代码结构

- `src/main.js`：创建场景、相机、渲染循环及输入事件。
- `src/scene/createSubjectManager.js`：主体注册、切换、当前翻页目标和镜头衔接。
- `src/objects/book/`：书本几何、材质、内页、翻页及入退场。
- `src/objects/foldout/createFoldout.js`：连续折页网格、阅读进度及入退场。
- `src/ui/createControlPanel.js`：工作台控制台。
- `src/bookEditor.js`：独立书本工作台。
- `server/storage.js`：SQLite 表结构、旧 JSON 导入、查询与静态快照导出。
- `src/environment/createEnvironment.js`：天空与光照；`src/objects/createCloudLayer.js`：云层。

书本混合模型测试与资产接口见 `docs/hybrid-book-asset-spec.md`。该测试页不替换主场景中的程序化书本。

## 独立数据服务

开发时书本编辑器、Studio 和展示页从 `/api/books` 读取数据，Vite 将 `/api` 转发到本机 `127.0.0.1:4174`。GitHub Pages 的生产构建从 `public/books.json` 读取已保存快照，不提供编辑接口。`start-studio.bat` 会同时启动本地 API 与 Vite。API 默认仅监听本机，不应公开部署未加鉴权的编辑接口。

## GitHub Pages 部署

独立仓库 `JemmaYum/JemmaYum.github.io` 使用 `.github/workflows/deploy-pages.yml`。推送到 `master` 后，GitHub Actions 安装依赖与 Chromium，运行 `npm run build`，再将 `dist/` 部署到 Pages。仓库 Pages 设置中的 Source 应选择 **GitHub Actions**。站点使用账号根地址，因此静态资源采用根路径。更新书本内容时先在本地保存并确认 `public/books.json` 与图片文件同步，然后提交快照和图片。

资产目录的第一阶段已接入 SQLite：`GET /api/assets` 可按 `type` 和 `status` 筛选，`GET /api/assets/:id` 查询单项。已有书本和天空预设已登记，现有书本与天空接口保持可用。数据结构与后续步骤见 [资产库设计](docs/asset-library-schema.md)。

Studio 可保存并发布场景方案。已发布场景通过 `?scene=<场景ID>&version=<版本号>` 加载；固定版本会记录环境、镜头及所引用书本和折页的具体版本。发布前需先发布有未保存修改的书本或折页。

## 当前边界

SQLite 写入接口由独立 Node 服务提供，默认仅监听本机。折页内容草稿保存在 SQLite，由程序绘制成纹理；简历、项目模板、视频口播、手写动画和时间轴仍在规划中。

## About Me：HTML 排版与三维折页

正式网站的 About Me 正文保存在 `src/objects/foldout/aboutMeContent.js`。编辑文案时保留章节、段落及小标题结构；封面、邮箱和社交平台信息也在该文件中。微信公众号名称目前在 `about/about.js` 和 `about/foldout.js` 中以文字展示，尚无链接或二维码。

- `/about/`：已定稿的完整 HTML 阅读版。页面结构在 `about/about.js`，样式在 `about/about.css`。
- `/about/foldout.html`：已定稿的固定纸面比例折页预览。分页脚本在 `about/foldout.js`，样式在 `about/foldout.css`。该预览以实际内容高度逐段分页，并标出无法容纳的页面。
- 三维折页已读取 `public/about/foldout/manifest.json`，逐面加载自动导出的 PNG；折页几何、入退场与翻页动画沿用原组件。首页有上一折、下一折按钮，手机可直接操作。

自动纹理流程已接入：`npm run render:about` 用本机 Chrome 打开 `/about/foldout.html`，检查溢出并逐面生成 PNG 与清单；`npm run dev` 启动前、`npm run build` 构建前都会自动执行。开发服务器运行时，修改 About Me 内容或折页预览脚本、样式会触发重新导出。导出使用 1440px 浏览器视口与 2 倍像素比，Linux 构建前需安装 Playwright Chromium（`npx playwright install chromium`），或通过 `CHROME_PATH` 指定已安装浏览器。

以后更新文案时，页数可能随文字长度变化。自动生成后仍需检查折面总数、标题与首段是否分离、是否有溢出、折痕是否遮字、纹理方向、清晰度、镜头阅读视角，以及手机上的可读性。尤其在增加或删减段落后，先看 `/about/foldout.html`，再检查三维折页。不要手动截图替换单页纹理作为长期维护方式。



## 首页内容选择

首页将 About Me 与书本选择并列放在玻璃入口中。书本圆盘从书单自动生成刻度，支持鼠标/触控拖动、滚轮和方向键切换；点击圆心可打开当前书本。折页的上一折/下一折按钮只在折页主体显示。正式网站不使用书本下拉菜单。

