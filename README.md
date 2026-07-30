# ExerPedia

面向健身新手的双语健身动作百科。V2 收录完整的 1,324 个动作，用户无需登录或创建训练计划，可以按身体部位、器械或中英文名称组合筛选。

## V2 功能

- 1,324 个动作、10 个身体部位、28 类器械，图片与 GIF 全部本地化
- 桌面和平板每页 24 条，手机每批 12 条无限加载
- 搜索、身体部位和器械组合筛选，并与 URL 查询参数双向同步
- 详情数据按身体部位拆成 10 个分片，按需加载并缓存
- 动作详情、执行步骤、安全提示和最多 4 个相关推荐
- 中英文界面、响应式布局、键盘导航和无障碍状态播报
- 首页半透明网格 3D 人体，支持拖拽旋转和部位选择

## 技术栈

- Vue 3 + TypeScript + Vite
- Vue Router（Hash 模式）
- Pinia + Vue I18n
- SCSS + CSS Variables
- GSAP + ScrollTrigger
- pnpm

## 本地运行

```bash
pnpm install
pnpm dev
```

生产构建：

```bash
pnpm build
pnpm preview
```

如需从父目录的 `exercises-dataset` 重新生成 V2 索引、详情分片和本地媒体：

```bash
pnpm prepare:data
```

动作名称已提供 1,324 条完整中文映射。维护时先在
`src/data/exercise-names.curated.zh.json` 增补人工术语，再运行：

```bash
pnpm translate:names
pnpm prepare:data
```

名称生成脚本只用于维护，不参与线上构建；构建校验会阻止英文回退名称进入产物。

完整质量检查：

```bash
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

`pnpm build` 会先运行数据完整性校验和 TypeScript 检查，再生成生产包。

## 页面

- `/#/`：品牌首页与身体部位入口
- `/#/explore`：搜索、身体部位与器械筛选
- `/#/exercise/:id`：独立动作详情
- 未知路由与无效动作 ID：404 状态

浏览页支持可分享、可恢复的查询参数，例如：

```text
/#/explore?q=press&body=chest&equipment=dumbbell&page=2
```

在手机端会自动忽略 `page`，改用无限加载；非法参数会安全移除。

## 自动化部署

推送到 `main` 后，GitHub Actions 会依次安装依赖、运行 ESLint、Prettier、自动化测试和生产构建，再发布到 GitHub Pages。也可以在 Actions 页面手动触发部署。

## 媒体说明

动作图片与 GIF 为 180×180 媒体，版权归 Gym Visual 所有。每个动作详情页均保留：

`© Gym visual — https://gymvisual.com/`

完整条款见 [NOTICE.md](./NOTICE.md) 与 [LICENSE](./LICENSE)。
