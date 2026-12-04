# 项目资产库：数据库结构草案

状态：资产目录、文件登记与书本显式发布已实施。`assets`、`asset_versions`、`asset_files` 已建立；`GET /api/assets` 与 `GET /api/assets/:id` 可读取目录，单项查询包含文件信息。其他类型接入尚未实施。目标是让展示、Studio、书本编辑器和未来的视频工具从同一个资产目录发现、读取并复用项目资产。天空只是当前已有的环境类型；未来场景类型不受天空结构限制。本阶段不建立场景与资产的关联。

## 边界与术语

- **资产**：有稳定 ID 的可复用对象，例如一本书、一份折页内容、一套环境预设、一份相机或动作配置、一个模型或贴图文件。`type` 描述类别，`subtype` 描述实现种类。
- **草稿**：资产当前可编辑状态。现有 `books`、`book_pages`、`sky_presets` 暂时继续承担类型专用草稿数据。
- **发布版本**：完整且不可变的 JSON 快照。视频制作引用明确的 `(asset_id, version)`，避免后续编辑改变历史画面。版本号按单个资产从 1 递增；`schema_version` 单独表示快照格式。
- **文件**：磁盘上的图片、模型、音频或视频。数据库保存路径、类型、大小和 SHA-256；不把大文件写进 SQLite。文件记录不等于书页顺序，书页顺序仍由书本数据表达。
- **场景方案**：将来是一种资产，包含自身环境、镜头等参数。将来再建立引用其他资产的关系；当前不把场景参数塞进 `sky_presets`。

## 核心表

以下为目标 DDL；迁移时使用 `CREATE TABLE IF NOT EXISTS`，不能重建现有表。

```sql
CREATE TABLE assets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN
    ('book', 'foldout', 'environment', 'camera', 'motion', 'scene', 'media', 'model', 'material')),
  subtype TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  origin TEXT NOT NULL DEFAULT 'native' CHECK (origin IN ('native', 'legacy', 'imported')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX assets_type_status_name ON assets(type, status, name);

CREATE TABLE asset_versions (
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL CHECK (version > 0),
  schema_version INTEGER NOT NULL CHECK (schema_version > 0),
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  content_sha256 TEXT NOT NULL CHECK (length(content_sha256) = 64),
  created_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, version)
);

CREATE TABLE asset_files (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  role TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  created_at TEXT NOT NULL
);
CREATE INDEX asset_files_asset_role ON asset_files(asset_id, role);
```

`assets` 不存易变的书本细节。资产当前草稿的类型专用表与 `assets.id` 使用同一个 ID。发布操作将完整草稿序列化到 `asset_versions.payload_json`，写入前检查格式并计算 SHA-256。发布版本不执行 UPDATE 或 DELETE；以后若需更正，创建新版本。`content_sha256` 根据规范化 JSON 计算，不依据字段顺序变化产生假版本。

`asset_files` 登记文件的**归属**与完整性，不取代文件系统。路径使用规范化的项目相对路径，拒绝 `..`、绝对路径和外部 URL。现有书页可能复用同一个源文件，因此单一 `asset_id` 归属不足以表达共享：迁移时将共享原图登记为独立 `media` 资产，书本版本以路径或未来的文件 ID 引用。现有书本专用上传图可归属于对应书本。文件替换生成新文件记录，旧文件在有发布版本引用时保留。

## 类型专用草稿

| 类型 | 当前草稿来源 | 接入方式 |
|---|---|---|
| `book` | `books` + `book_pages` | 保留原表和原 ID；新增一条同 ID 的 `assets` 目录记录。书页顺序、Markdown、封面、配色和数值仍由原表维护。 |
| `environment` | `sky_presets` | 同 ID 登记到 `assets`，`subtype='sky'`。当前数据只覆盖天空、云层，不代表整个场景。 |
| `foldout` | 当前写在 `createFoldout.js` | 本阶段登记为待资产化项目；等内容和几何参数从代码抽出后再建立草稿存储。 |
| `camera` / `motion` | 当前写在相机、主体和动作模块 | 先盘点参数及单位，再决定草稿结构；不能把运行时坐标直接当作已发布资产。 |
| `media` / `model` / `material` | `public/assets/` 与部分 Blender 源文件 | 文件清单经选择性导入；避免把构建产物、预览截图和临时备份自动入库。 |
| `scene` | 尚不存在 | 预留类型；后续场景方案的草稿表和引用关系单独设计。 |

`assets.type` 是目录分类，不应被用作工厂名称。前端的主体注册仍负责“如何渲染”；资产目录负责“有什么内容、版本和文件”。

## 现有数据迁移映射

1. 先备份 `data/omnia.sqlite`、`public/assets/` 和现有 JSON 快照；在一笔事务中建立新表并为现有书本、天空预设补目录记录。迁移标记写入 `metadata`，可重复运行且不重复登记。
2. 对每个 `books.id` 建立 `assets(id=books.id, type='book', name=books.name, origin='legacy')`。现有页面、图片路径、顺序和书本 ID 原样保留。后续保存书本时同步更新目录名称和时间。
3. 对每个 `sky_presets.id` 建立 `assets(id=sky_presets.id, type='environment', subtype='sky', name=sky_presets.name, origin='legacy')`。目前天空预设没有修改接口，发布版本可在迁移时由其完整记录生成版本 1；书本仍可继续编辑，须显式发布才生成固定版本。
4. 扫描文件时仅登记已被书本记录引用的封面与内页、以及明确选定的模型和贴图。记录缺失文件，不修改或删除原路径；相同路径只建一条文件记录。
5. 本阶段保持 `/api/books`、`/api/sky-presets` 的响应和写入行为。新增目录与发布 API 时再接入，避免一次迁移同时改变编辑流程。

## 需要在实施时固定的规则

- 目录 ID 全局唯一；已有 `book-*`、`original-journal` 和天空预设 ID 不改名。新资产使用类型前缀加 UUID，名称允许重复。
- 目录只表明存在资产；没有发布版本的草稿不能被要求固定复现的视频任务引用。
- 发布版本的 JSON 必须包含渲染所需参数、内容顺序和文件引用；仅有数据库行 ID 不够复现。
- 外部工具按资产类型、ID、版本查询；`latest` 只能用于编辑预览，正式视频输入使用具体版本。
- 场景关系未来单独增加，例如 `scene_asset_refs(scene_asset_id, scene_version, slot, asset_id, asset_version, overrides_json)`；此表本阶段不创建。场景本身也需有固定版本。

## 实施顺序

### 文件盘点结果（2026-11-29）

项目的 `public/assets/` 和 `assets/blender/` 共发现 80 个文件。已登记当前书本引用的内页与封面、书本材质使用的贴图，以及 5 个书本 GLB 模型；运行时目录读到 34 个 `media` 和 5 个 `model` 文件资产。文件记录含路径、媒体类型、大小和 SHA-256，归属为独立文件资产，便于后续被多本书或视频复用。未被当前书本引用的页面图片、Blender 源文件及 `.blend1` 备份暂不自动入库；没有移动、覆盖或删除文件。服务启动时补登记，书本保存或图片上传后补登记新引用；若已登记路径的文件内容变化，会告警而不静默改写原校验值。

## 后续顺序

### 书本固定版本发布（已实施）

书本工作台的“发布固定版本”先保存当前草稿，再调用 `POST /api/books/:id/publish`。服务复制该书当前引用的内页与封面图片到 `public/assets/versions/books/<id>/<publication-id>/`，记录每个副本的 SHA-256，并将完整书本数据与副本路径写入不可变的 `asset_versions`。版本号按书递增；草稿后续修改不会改变旧版本。`GET /api/assets/:id/versions` 列出版本，`GET /api/assets/:id/versions/:version` 返回固定快照。模型、程序化几何、材质实现和动画代码尚未纳入书本版本，因此跨代码版本的完整画面复现仍需锁定应用代码版本。缺失的图片会使发布失败，不生成数据库版本。

### 共用书本基础外观（已实施）

`book-base-procedural` 是独立的 `model` 类型资产，子类型为 `procedural-book-base`。定义集中在 `src/objects/book/bookBaseAppearance.js`，包含书本根节点初始变换、共用纸张与封面基础材质、织物法线贴图路径和渲染器标识；每本书的可编辑设计参数仍留在该书记录中。服务启动时记录相关实现文件与贴图的 SHA-256；定义或实现文件变化会生成新的基础外观版本。新发布的书本版本会记录 `baseAppearance.assetId` 和 `baseAppearance.version`。这提供了明确的版本关联和变更追踪，但旧代码与其依赖没有打包成可执行历史渲染器；跨代码版本重现完整画面仍需保留对应应用版本。

### 折页基础外观与内容（已开始拆分）

`foldout-base-procedural` 登记为共用基础外观资产，定义在 `src/objects/foldout/foldoutBaseAppearance.js`，包含折页段数、尺寸、画布、纸张与边线材质、颜色和入退场时长。`foldout-introduction` 登记为独立折页内容资产，代码定义在 `src/objects/foldout/foldoutContent.js`，作为当前八段内容的初始数据与回退。渲染器 `createFoldout.js` 使用基础定义和读取到的内容草稿；服务启动时为基础定义记录实现指纹。场景与折页资产的关联仍未建立。

现已增加 `foldout_drafts` 保存折页内容草稿，首次启动时以现有八段内容初始化，不覆盖后续编辑。`GET /api/foldouts` 读取，`POST /api/foldouts` 保存，`POST /api/foldouts/:id/publish` 发布固定版本。Studio 的“折页内容”面板可以新建、选择、编辑、保存和发布；渲染器在启动时读取默认折页内容，并可实时更新纹理。旧版代码内容仅作为服务不可用时的回退。场景与折页资产的关联仍未建立。

### 环境基础定义与方案（已实施）

`environment-base-sky` 是独立的 `environment` 资产，子类型为 `procedural-sky-base`。`src/environment/environmentBase.js` 集中了天空球与着色器默认值、环境和太阳光、四层云的结构及可调参数默认值；天空与云层渲染模块使用它。服务启动时记录定义和实现文件的 SHA-256，变化时生成新的基础环境版本。已有 `sky_presets` 保持原 ID 和环境数值，并增加 `base_asset_id`、`base_version`；新保存的方案也记录当前基础环境版本。旧预设原先发布的历史快照保持不变，因此旧快照可能没有基础版本引用；读取当前预设记录会得到补齐的引用。环境资产不包含镜头、主体选择或场景摆放。

### 场景方案（已实施初版）

`scene_drafts` 保存通用场景类型和环境、云层、镜头、初始主体参数；`scene_asset_refs` 以具名位置引用书本、折页与基础资产，可选固定版本。`scene-sky-main` 是从当前代码组装方式登记的首个天空场景，保留默认环境与两种主体的推荐镜头。已有天空预设仍是环境资产，不自动转换为完整场景。`GET /api/scenes` 列表、`GET /api/scenes/:id` 单项、`POST /api/scenes` 保存、`GET /api/scenes/:id/resolve` 返回场景及引用的资产数据。页面启动时通过整套接口加载；Studio 可选择、新建和保存方案。时间轴与复杂主体编排尚未实现。

场景固定版本发布已接入：`POST /api/scenes/:id/publish` 锁定场景参数与每个引用资产的版本。草稿引用的书本或折页若有未发布修改，发布会拒绝并提示先发布对应资产。`GET /api/scenes/:id/versions/:version/resolve` 一次返回固定场景和引用内容；页面可用 `?scene=<id>&version=<版本号>` 加载。Studio 的场景方案面板提供发布按钮。时间轴与复杂主体编排仍未实现。

先实现无损迁移与目录读取；再接入书本保存的目录同步；随后实现显式发布和文件登记。完成这些后，才把折页、镜头、动作和其他场景类型逐步资产化。每一步都要确认已有书本编辑、三页面读取和图片路径继续有效。
